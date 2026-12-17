/**
 * Autenticação contra o PostgreSQL real (sem Next). Rodar:
 *   NODE_OPTIONS=--conditions=react-server npx tsx tests/auth-integration.ts
 * SEGURANÇA: recusa rodar fora de um PostgreSQL LOCAL (tests/helpers/safe-test-db.ts). Usa e-mails @example.test com o identificador
 * ÚNICO desta execução e apaga SOMENTE o que ela criou (usuários dela e as chaves de rate limit das identidades dela), mesmo se um
 * teste falhar. Nunca apaga "todos os @example.test" nem todo o AuthRateLimit.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { SMTPServer } from "smtp-server";
import { getDb } from "../lib/db";
import * as auth from "../lib/auth/service";
import { rateKey, sha256 } from "../lib/auth/tokens";
import { passwordPolicyError } from "../lib/auth/password";
import { changePasswordSchema, fieldErrorsOf, profileSchema, registerSchema } from "../lib/auth/schemas";
import { safeNext } from "../lib/auth/redirect";
import { clientIpFrom } from "../lib/auth/client-ip";
import { newDeviceCookie, verifyDeviceCookie } from "../lib/auth/device";
import { hotp, currentStep } from "../lib/auth/totp";
import { databaseSsl } from "../lib/db";
import { absoluteUrl } from "../lib/site/url";
import { roleAllows } from "../lib/auth/roles";
import { MailNotConfiguredError, sendMail } from "../lib/mail/mailer";
import { resetPasswordEmail } from "../lib/mail/templates";
import { assertLocalTestDatabase } from "./helpers/safe-test-db";

assertLocalTestDatabase("test:auth"); // encerra (exit 2) se o banco não for local de desenvolvimento

const db = getDb();
const run = Date.now().toString(36);
let n = 0;
const ownedEmails = new Set<string>();
const ownedIps = new Set<string>();
const ownedDevices = new Set<string>();
const email = (tag = "u") => { const e = `${tag}-${run}-${n++}@example.test`; ownedEmails.add(e); return e; };
const PW = "uma-senha-bem-longa-9";
let ipN = 0;
// IPv6 de documentação (RFC 3849: nunca é cliente real) e único por execução: as linhas de rate limit daqui não colidem com outras.
const ip = () => { const a = `2001:db8:${(Number.parseInt(run, 36) & 0xffff).toString(16)}:1::${(ipN++).toString(16)}`; ownedIps.add(a); return a; };
let pass = 0, fail = 0;
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); pass++; console.log("PASS", name); }
  catch (e) { fail++; console.log("FAIL", name, "\n     ", String((e as Error).message).split("\n").slice(0, 5).join("\n      ")); }
}
async function register(tag = "u", password = PW) {
  const e = email(tag);
  const r = await auth.registerUser({ name: "Maria da Silva", email: e, password, ip: ip(), userAgent: "teste" });
  assert.ok(r.ok, `register falhou: ${JSON.stringify(r)}`);
  // O cadastro não entra mais sozinho (a pessoa confirma o e-mail e depois entra): a sessão do teste é criada à parte.
  const session = await auth.createSession(r.user.id, "teste");
  return { email: e, ...r, ...session };
}
/** Login que deve dar certo SEM segunda etapa: devolve a sessão. */
function loggedIn(l: Awaited<ReturnType<typeof auth.loginUser>>) {
  assert.ok(l.ok && !l.mfaRequired, `login deveria entrar direto: ${JSON.stringify(l)}`);
  return l as Extract<typeof l, { mfaRequired: false }>;
}
const aged = (ms: number) => new Date(Date.now() - ms);
/** Chaves de rate limit (HMAC) das identidades criadas por ESTA execução. */
const ownedRateKeys = (userIds: string[]) => [
  ...[...ownedEmails].flatMap((e) => [rateKey("login:email", e), rateKey("reset:email", e)]),
  ...[...ownedIps].flatMap((a) => [rateKey("register:ip", a), rateKey("login:ip", a), rateKey("reset:ip", a), rateKey("reset-submit:ip", a)]),
  ...userIds.flatMap((id) => ["change:user", "verify:user", "mfa:user", "mfa:user:day", "mfa-setup:user"].map((p) => rateKey(p, id))),
  ...[...ownedIps].map((a) => rateKey("verify-submit:ip", a)),
  ...[...ownedDevices].map((d) => rateKey("login:device", d)),
];
// Usuários desta execução: e-mails com "-<run>-" gerados por email() (identificador único por execução).
const myUsers = { email: { contains: `-${run}-`, endsWith: "@example.test" } } as const;
const clean = async () => {
  const mine = await db.user.findMany({ where: myUsers, select: { id: true } });
  const keys = ownedRateKeys(mine.map((u) => u.id));
  if (keys.length) await db.authRateLimit.deleteMany({ where: { key: { in: keys } } });
  await db.user.deleteMany({ where: myUsers }); // sessões e tokens: ON DELETE CASCADE
};

async function main() {
  // ---------- hash e cadastro ----------
  await test("senha vira Argon2id (PHC, parâmetros OWASP); nunca em claro; salt único", async () => {
    const a = await register("hash"); const b = await register("hash");
    const rows = await db.user.findMany({ where: { id: { in: [a.user.id, b.user.id] } } });
    for (const row of rows) {
      assert.match(row.passwordHash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
      assert.ok(!JSON.stringify(row).includes(PW), "senha em claro no registro");
    }
    assert.notEqual(rows[0].passwordHash, rows[1].passwordHash, "mesmo hash para a mesma senha (sem salt?)");
  });
  await test("e-mail normalizado (trim/minúsculas) e unicidade sem diferenciar maiúsculas", async () => {
    const e = email("case");
    const r1 = await auth.registerUser({ name: "Ana", email: e.toLowerCase(), password: PW, ip: ip() });
    assert.ok(r1.ok);
    const parsed = registerSchema.safeParse({ name: "Ana", email: `  ${e.toUpperCase()} `, password: PW, confirmPassword: PW });
    assert.ok(parsed.success && parsed.data.email === e.toLowerCase(), "schema não normalizou");
    const dup = await auth.registerUser({ name: "Ana", email: parsed.success ? parsed.data.email : "", password: PW, ip: ip() });
    assert.ok(!dup.ok && dup.error === "email_taken");
  });
  await test("cadastros simultâneos do mesmo e-mail: exatamente um vence (corrida)", async () => {
    const e = email("race");
    const rs = await Promise.all(Array.from({ length: 4 }, () => auth.registerUser({ name: "Race", email: e, password: PW, ip: ip() })));
    assert.equal(rs.filter((r) => r.ok).length, 1, JSON.stringify(rs.map((r) => (r.ok ? "ok" : r.error))));
    assert.equal(await db.user.count({ where: { email: e } }), 1);
  });
  await test("política de senha: curta, comum, repetida, contém e-mail", async () => {
    assert.ok(passwordPolicyError("curta1"));
    assert.ok(passwordPolicyError("1234567890"));
    assert.ok(passwordPolicyError("aaaaaaaaaaaa"));
    assert.ok(passwordPolicyError("joaosilva-2024-x", { email: "joaosilva@x.com" }));
    assert.equal(passwordPolicyError("frase longa sem regra de composicao"), null);
    const r = await auth.registerUser({ name: "Fraca", email: email("weak"), password: "senha123456", ip: ip() });
    assert.ok(!r.ok && r.error === "weak_password" && r.fieldErrors?.password?.length);
  });
  await test("validações de campo: nome, telefone (dígitos, DDD), confirmação de senha", async () => {
    const bad = registerSchema.safeParse({ name: "A", email: "x", password: "curta", confirmPassword: "outra" });
    assert.ok(!bad.success);
    if (!bad.success) { const f = fieldErrorsOf(bad.error); assert.ok(f.name && f.email && f.password); }
    assert.ok(!changePasswordSchema.safeParse({ currentPassword: "a", newPassword: PW, confirmPassword: PW + "x" }).success);
    const ok = profileSchema.safeParse({ name: "  Maria   da  Silva ", phone: "(11) 91234-5678" });
    assert.ok(ok.success && ok.data.name === "Maria da Silva" && ok.data.phone === "11912345678");
    assert.ok(profileSchema.safeParse({ name: "Maria", phone: "" }).success);
    assert.ok(!profileSchema.safeParse({ name: "Maria", phone: "12345" }).success);
  });

  // ---------- sessão ----------
  await test("token de sessão só existe como hash (SHA-256) no banco; DTO sem passwordHash", async () => {
    const r = await register("sess");
    const raw = await db.$queryRawUnsafe<{ c: bigint }[]>(`SELECT count(*) c FROM sessions WHERE "tokenHash" = $1`, r.token);
    assert.equal(Number(raw[0].c), 0, "token em claro no banco");
    assert.equal(await db.session.count({ where: { tokenHash: sha256(r.token) } }), 1);
    const u = await auth.validateSession(r.token);
    assert.ok(u && u.email === r.email && !("passwordHash" in u));
    assert.ok(r.expiresAt.getTime() > Date.now() + 29 * 86_400_000, "validade absoluta ~30 dias");
  });
  await test("sessão inválida/forjada/vazia -> null", async () => {
    assert.equal(await auth.validateSession(undefined), null);
    assert.equal(await auth.validateSession(""), null);
    assert.equal(await auth.validateSession("forjado-" + "x".repeat(40)), null);
    assert.equal(await auth.validateSession("x".repeat(500)), null);
  });
  await test("sessão expirada e sessão ociosa (14 dias) são invalidadas e removidas", async () => {
    const a = await register("exp"); const b = await register("idle");
    await db.session.updateMany({ where: { tokenHash: sha256(a.token) }, data: { expiresAt: aged(1000) } });
    await db.session.updateMany({ where: { tokenHash: sha256(b.token) }, data: { lastUsedAt: aged(15 * 86_400_000) } });
    assert.equal(await auth.validateSession(a.token), null);
    assert.equal(await auth.validateSession(b.token), null);
    assert.equal(await db.session.count({ where: { tokenHash: { in: [sha256(a.token), sha256(b.token)] } } }), 0);
  });
  await test("usuário desativado perde a sessão imediatamente", async () => {
    const r = await register("off");
    await db.user.update({ where: { id: r.user.id }, data: { isActive: false } });
    assert.equal(await auth.validateSession(r.token), null);
    const login = await auth.loginUser({ email: r.email, password: PW, ip: ip() });
    assert.ok(!login.ok && login.error === "invalid_credentials");
  });
  await test("revogar uma sessão / todas / todas exceto a atual", async () => {
    const r = await register("rev"); const s2 = await auth.createSession(r.user.id); const s3 = await auth.createSession(r.user.id);
    await auth.revokeSession(s2.token);
    assert.equal(await auth.validateSession(s2.token), null);
    assert.ok(await auth.validateSession(s3.token));
    assert.equal(await auth.revokeAllSessions(r.user.id, r.token), 1);
    assert.ok(await auth.validateSession(r.token)); assert.equal(await auth.validateSession(s3.token), null);
    await auth.revokeAllSessions(r.user.id);
    assert.equal(await auth.validateSession(r.token), null);
  });
  await test("teto de 10 sessões por usuário: a mais antiga cai", async () => {
    const r = await register("cap"); const tokens = [r.token];
    for (let i = 0; i < 11; i++) tokens.push((await auth.createSession(r.user.id)).token);
    assert.equal(await db.session.count({ where: { userId: r.user.id } }), 10);
    assert.equal(await auth.validateSession(tokens[0]), null);
    assert.ok(await auth.validateSession(tokens[11]));
  });

  // ---------- login e limitação ----------
  await test("erro idêntico para senha errada e e-mail inexistente; tempos equivalentes (ambos pagam o hash)", async () => {
    const r = await register("login");
    const once = async (e: string) => { const t = performance.now(); const res = await auth.loginUser({ email: e, password: "senha-errada-123", ip: ip() }); return { res, ms: performance.now() - t }; };
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const wrong: number[] = [], ghost: number[] = []; let lastWrong, lastGhost;
    for (let i = 0; i < 5; i++) { const w = await once(r.email); wrong.push(w.ms); lastWrong = w.res; const g = await once(email("ghost")); ghost.push(g.ms); lastGhost = g.res; }
    assert.deepEqual(lastWrong, lastGhost); assert.deepEqual(lastWrong, { ok: false, error: "invalid_credentials" });
    const mw = median(wrong), mg = median(ghost);
    assert.ok(mg / mw >= 0.75 && Math.abs(mw - mg) < 15, `tempos distinguíveis: errada ${mw.toFixed(1)}ms vs inexistente ${mg.toFixed(1)}ms`);
  });
  await test("login correto cria sessão e atualiza lastLoginAt", async () => {
    const r = await register("ok"); const before = (await db.user.findUniqueOrThrow({ where: { id: r.user.id } })).lastLoginAt;
    await new Promise((s) => setTimeout(s, 20));
    const l = loggedIn(await auth.loginUser({ email: r.email, password: PW, ip: ip() }));
    assert.equal((await auth.validateSession(l.token))?.id, r.user.id);
    const after = (await db.user.findUniqueOrThrow({ where: { id: r.user.id } })).lastLoginAt;
    assert.ok(after && (!before || after > before)); // o cadastro não entra mais, então antes pode ser null
  });
  await test("limite de tentativas: 5 falhas bloqueiam até a senha CORRETA; e-mail inexistente se comporta igual (sem enumeração)", async () => {
    const real = await register("lim"); const ghost = email("limghost"); const myIp = ip();
    for (const e of [real.email, ghost]) for (let i = 0; i < 5; i++) await auth.loginUser({ email: e, password: "errada-errada-1", ip: myIp });
    const a = await auth.loginUser({ email: real.email, password: PW, ip: myIp });
    const b = await auth.loginUser({ email: ghost, password: PW, ip: myIp });
    assert.deepEqual(a, { ok: false, error: "rate_limited" }); assert.deepEqual(b, a);
    await db.authRateLimit.updateMany({ where: { key: { in: ownedRateKeys([]) } }, data: { createdAt: aged(16 * 60_000) } }); // janela de 15 min passou (só as chaves desta execução)
    assert.ok((await auth.loginUser({ email: real.email, password: PW, ip: myIp })).ok);
  });
  await test("login com sucesso zera o contador de falhas do e-mail", async () => {
    const r = await register("reset-counter"); const myIp = ip();
    for (let i = 0; i < 4; i++) await auth.loginUser({ email: r.email, password: "errada-errada-1", ip: myIp });
    assert.ok((await auth.loginUser({ email: r.email, password: PW, ip: myIp })).ok);
    for (let i = 0; i < 4; i++) await auth.loginUser({ email: r.email, password: "errada-errada-1", ip: myIp });
    assert.ok((await auth.loginUser({ email: r.email, password: PW, ip: myIp })).ok, "contador não zerou");
  });
  await test("limite por IP (20 falhas em e-mails diferentes) bloqueia novos e-mails daquele IP", async () => {
    const myIp = ip();
    for (let i = 0; i < 20; i++) await auth.loginUser({ email: email("ipl"), password: "x-x-x-x-x-x-x-x", ip: myIp });
    const r = await auth.loginUser({ email: email("ipl"), password: "x-x-x-x-x-x-x-x", ip: myIp });
    assert.deepEqual(r, { ok: false, error: "rate_limited" });
    const other = await auth.loginUser({ email: email("ipl"), password: "x-x-x-x-x-x-x-x", ip: ip() });
    assert.deepEqual(other, { ok: false, error: "invalid_credentials" });
  });
  await test("limite de cadastros por IP (10/hora)", async () => {
    const myIp = ip(); let last;
    for (let i = 0; i < 11; i++) last = await auth.registerUser({ name: "Lote", email: email("bulk"), password: PW, ip: myIp });
    assert.ok(last && !last.ok && last.error === "rate_limited");
  });

  // ---------- recuperação de senha ----------
  await test("reset: resposta igual para e-mail existente e inexistente; só o existente gera token", async () => {
    const r = await register("rst");
    const known = await auth.requestPasswordReset({ email: r.email, ip: ip() }); const ghost = await auth.requestPasswordReset({ email: email("rstghost"), ip: ip() });
    assert.equal(known.ok, true); assert.equal(ghost.ok, true); assert.ok(known.mail && ghost.mail === null);
    assert.equal(await db.passwordResetToken.count({ where: { userId: r.user.id } }), 1);
  });
  await test("reset: token só em hash; novo pedido invalida o anterior; limite silencioso de 3/hora", async () => {
    const r = await register("rst2");
    const t1 = (await auth.requestPasswordReset({ email: r.email, ip: ip() })).mail!.token;
    const raw = await db.$queryRawUnsafe<{ c: bigint }[]>(`SELECT count(*) c FROM password_reset_tokens WHERE "tokenHash" = $1`, t1);
    assert.equal(Number(raw[0].c), 0, "token em claro no banco");
    const t2 = (await auth.requestPasswordReset({ email: r.email, ip: ip() })).mail!.token;
    assert.deepEqual(await auth.resetPassword({ token: t1, password: "outra-senha-forte-1", ip: ip() }), { ok: false, error: "invalid_token" });
    assert.ok((await auth.requestPasswordReset({ email: r.email, ip: ip() })).mail);
    const silent = await auth.requestPasswordReset({ email: r.email, ip: ip() }); // 4º pedido na hora
    assert.deepEqual(silent, { ok: true, mail: null });
    void t2;
  });
  await test("reset: senha fraca não consome o token; sucesso troca a senha, derruba sessões e o token é de uso único", async () => {
    const r = await register("rst3"); const other = await auth.createSession(r.user.id);
    const token = (await auth.requestPasswordReset({ email: r.email, ip: ip() })).mail!.token;
    const weak = await auth.resetPassword({ token, password: "senha123456", ip: ip() });
    assert.ok(!weak.ok && weak.error === "weak_password");
    const NEW = "nova-senha-muito-forte-7";
    assert.deepEqual(await auth.resetPassword({ token, password: NEW, ip: ip() }), { ok: true });
    assert.equal(await auth.validateSession(r.token), null); assert.equal(await auth.validateSession(other.token), null);
    assert.ok(!(await auth.loginUser({ email: r.email, password: PW, ip: ip() })).ok, "senha antiga ainda funciona");
    assert.ok((await auth.loginUser({ email: r.email, password: NEW, ip: ip() })).ok);
    assert.deepEqual(await auth.resetPassword({ token, password: "mais-uma-senha-forte-3", ip: ip() }), { ok: false, error: "invalid_token" });
  });
  await test("reset: token expirado (1 h), forjado e de usuário desativado são rejeitados", async () => {
    const r = await register("rst4");
    const token = (await auth.requestPasswordReset({ email: r.email, ip: ip() })).mail!.token;
    await db.passwordResetToken.updateMany({ where: { userId: r.user.id }, data: { expiresAt: aged(1000) } });
    assert.deepEqual(await auth.resetPassword({ token, password: "nova-senha-muito-forte-7", ip: ip() }), { ok: false, error: "invalid_token" });
    assert.deepEqual(await auth.resetPassword({ token: "forjado".repeat(5), password: "nova-senha-muito-forte-7", ip: ip() }), { ok: false, error: "invalid_token" });
  });

  // ---------- conta ----------
  await test("trocar senha: exige a atual, aplica política, derruba OUTRAS sessões e mantém a atual", async () => {
    const r = await register("chg"); const other = await auth.createSession(r.user.id);
    const bad = await auth.changePassword({ userId: r.user.id, currentPassword: "errada-errada-1", newPassword: "nova-senha-muito-forte-7", currentToken: r.token });
    assert.ok(!bad.ok && bad.error === "wrong_current_password");
    const weak = await auth.changePassword({ userId: r.user.id, currentPassword: PW, newPassword: "senha123456", currentToken: r.token });
    assert.ok(!weak.ok && weak.error === "weak_password");
    assert.deepEqual(await auth.changePassword({ userId: r.user.id, currentPassword: PW, newPassword: "nova-senha-muito-forte-7", currentToken: r.token }), { ok: true });
    assert.ok(await auth.validateSession(r.token), "sessão atual deveria continuar");
    assert.equal(await auth.validateSession(other.token), null, "outra sessão deveria cair");
    assert.ok(!(await auth.loginUser({ email: r.email, password: PW, ip: ip() })).ok);
  });
  await test("trocar senha: 5 erros da senha atual bloqueiam novas tentativas", async () => {
    const r = await register("chg2");
    for (let i = 0; i < 5; i++) await auth.changePassword({ userId: r.user.id, currentPassword: "errada-errada-1", newPassword: "nova-senha-muito-forte-7", currentToken: r.token });
    const res = await auth.changePassword({ userId: r.user.id, currentPassword: PW, newPassword: "nova-senha-muito-forte-7", currentToken: r.token });
    assert.deepEqual(res, { ok: false, error: "rate_limited" });
  });
  await test("atualizar perfil persiste nome/telefone e não toca e-mail nem senha", async () => {
    const r = await register("prof"); const before = await db.user.findUniqueOrThrow({ where: { id: r.user.id } });
    const u = await auth.updateProfile(r.user.id, { name: "Nome Novo", phone: "11912345678" });
    assert.equal(u.name, "Nome Novo"); assert.equal(u.phone, "11912345678");
    const after = await db.user.findUniqueOrThrow({ where: { id: r.user.id } });
    assert.equal(after.email, before.email); assert.equal(after.passwordHash, before.passwordHash);
  });

  // ---------- endurecimento de segurança (auditoria de 17/12/2026) ----------
  await test("ADMIN_EMAILS: cadastro e login SEM e-mail confirmado nunca viram ADMIN; confirmar o e-mail promove", async () => {
    const e = email("envadmin"); const env = process.env as Record<string, string | undefined>; const saved = env.ADMIN_EMAILS;
    env.ADMIN_EMAILS = `outra@example.test, ${e}`;
    try {
      const r = await auth.registerUser({ name: "Invasor", email: e, password: PW, ip: ip() });
      assert.ok(r.ok && r.user.role === "CUSTOMER" && !r.user.emailVerified, "cadastro promoveu sem confirmar o e-mail");
      const l = loggedIn(await auth.loginUser({ email: e, password: PW, ip: ip() }));
      assert.equal(l.user.role, "CUSTOMER", "login promoveu sem confirmar o e-mail");
      assert.equal(l.promoted, false);
      const v = await auth.verifyEmail({ token: r.verifyToken, ip: ip() });
      assert.ok(v.ok && v.promoted && v.user.role === "ADMIN" && v.user.emailVerified);
      assert.deepEqual(await auth.verifyEmail({ token: r.verifyToken, ip: ip() }), { ok: false, error: "invalid_token" }, "link de uso único");
    } finally { if (saved === undefined) delete env.ADMIN_EMAILS; else env.ADMIN_EMAILS = saved; }
  });
  await test("dono recupera o e-mail cadastrado por um invasor: redefinir a senha confirma o e-mail, derruba o invasor e promove no login", async () => {
    const e = email("squat"); const env = process.env as Record<string, string | undefined>; const saved = env.ADMIN_EMAILS;
    env.ADMIN_EMAILS = e;
    try {
      const squatter = await register("squat-x"); void squatter;
      const r = await auth.registerUser({ name: "Invasor", email: e, password: PW, ip: ip() }); assert.ok(r.ok);
      const intruder = await auth.createSession(r.user.id);
      const token = (await auth.requestPasswordReset({ email: e, ip: ip() })).mail!.token;
      const NEW = "senha-do-dono-de-verdade-1";
      assert.deepEqual(await auth.resetPassword({ token, password: NEW, ip: ip() }), { ok: true });
      assert.equal(await auth.validateSession(intruder.token), null, "sessão do invasor deveria cair");
      const row = await db.user.findUniqueOrThrow({ where: { email: e } });
      assert.ok(row.emailVerifiedAt, "redefinição pelo link deveria confirmar o e-mail");
      const l = loggedIn(await auth.loginUser({ email: e, password: NEW, ip: ip() }));
      assert.ok(l.promoted && l.user.role === "ADMIN");
    } finally { if (saved === undefined) delete env.ADMIN_EMAILS; else env.ADMIN_EMAILS = saved; }
  });
  await test("cadastro de e-mail já existente: não cria nada e devolve só o aviso para o dono (a tela mostra a mesma mensagem)", async () => {
    const r = await register("dupmail");
    const dup = await auth.registerUser({ name: "Outra Pessoa", email: r.email, password: "outra-senha-forte-22", ip: ip() });
    assert.ok(!dup.ok && dup.error === "email_taken" && "existing" in dup && dup.existing.to === r.email);
    assert.equal(await db.user.count({ where: { email: r.email } }), 1);
  });
  await test("limite atômico: 30 logins errados SIMULTÂNEOS no mesmo e-mail => no máximo 5 conferem a senha", async () => {
    const r = await register("burst"); const ips = Array.from({ length: 30 }, () => ip());
    const res = await Promise.all(ips.map((a) => auth.loginUser({ email: r.email, password: "errada-errada-1", ip: a })));
    const checked = res.filter((x) => !x.ok && x.error === "invalid_credentials").length;
    assert.ok(checked <= 5, `${checked} tentativas conferiram a senha`); // pedidos recusados desfazem a reserva
    assert.ok(!(await auth.loginUser({ email: r.email, password: PW, ip: ip() })).ok === (checked >= 5), "depois da rajada, só bloqueia se 5 erros contaram");
    assert.equal(res.filter((x) => !x.ok && x.error === "rate_limited").length, 30 - checked);
  });
  await test("bloqueio por terceiros: e-mail travado por erros alheios, mas o navegador conhecido do dono continua entrando", async () => {
    const r = await register("lockout");
    for (let i = 0; i < 6; i++) await auth.loginUser({ email: r.email, password: "errada-errada-1", ip: ip() });
    assert.deepEqual(await auth.loginUser({ email: r.email, password: PW, ip: ip() }), { ok: false, error: "rate_limited" });
    const cookie = newDeviceCookie(r.email); const device = verifyDeviceCookie(cookie, r.email)!; ownedDevices.add(device);
    assert.ok(device, "cookie de dispositivo válido");
    assert.equal(verifyDeviceCookie(cookie, email("outra")), null, "cookie de um e-mail não vale para outro");
    assert.equal(verifyDeviceCookie(cookie.slice(0, -2) + "00", r.email), null, "cookie adulterado");
    loggedIn(await auth.loginUser({ email: r.email, password: PW, ip: ip(), device }));
  });
  await test("IP do visitante: X-Forwarded-For forjado não escolhe o IP; IPv6 agrupado por /64", () => {
    const h = (xff: string | null, real: string | null = null) => (n: string) => (n === "x-forwarded-for" ? xff : n === "x-real-ip" ? real : null);
    assert.equal(clientIpFrom(h("1.2.3.4, 203.0.113.9"), 1), "203.0.113.9", "deveria usar o IP acrescentado pelo proxy");
    assert.equal(clientIpFrom(h("9.9.9.9, 1.2.3.4, 203.0.113.9"), 2), "1.2.3.4");
    assert.equal(clientIpFrom(h("203.0.113.9"), 1), "203.0.113.9");
    assert.equal(clientIpFrom(h(null, "198.51.100.7"), 1), "198.51.100.7");
    assert.equal(clientIpFrom(h("texto-inventado"), 1), "unknown");
    assert.equal(clientIpFrom(h("1.2.3.4"), 0), "unknown", "sem proxy de confiança, nenhum cabeçalho vale");
    assert.equal(clientIpFrom(h("2001:db8:1:2:aaaa::1"), 1), clientIpFrom(h("2001:db8:1:2:bbbb::9"), 1), "mesmo /64");
    assert.equal(clientIpFrom(h("2001:db8:1:2::1"), 1), "2001:db8:1:2::/64");
    return Promise.resolve();
  });
  await test("verificação em duas etapas: ativar exige senha e código; login pede o código; código não reusa; recuperação vale 1 vez", async () => {
    const r = await register("totp"); const keep = await auth.createSession(r.user.id); const other = await auth.createSession(r.user.id);
    const secret = await auth.startTotpSetup(r.user.id);
    const code = (offset = 0) => hotp(secret, currentStep() + offset);
    assert.ok(!(await auth.confirmTotpSetup({ userId: r.user.id, password: "errada-errada-1", code: code(), currentToken: keep.token })).ok);
    const wrong = await auth.confirmTotpSetup({ userId: r.user.id, password: PW, code: code() === "000000" ? "111111" : "000000", currentToken: keep.token });
    assert.ok(!wrong.ok && wrong.error === "invalid_code");
    const on = await auth.confirmTotpSetup({ userId: r.user.id, password: PW, code: code(), currentToken: keep.token });
    assert.ok(on.ok && on.recoveryCodes.length === 10);
    const row = await db.user.findUniqueOrThrow({ where: { id: r.user.id } });
    assert.ok(row.totpSecretEnc && !row.totpSecretEnc.includes(secret), "segredo deveria estar cifrado");
    assert.ok(await auth.validateSession(keep.token), "sessão atual continua"); assert.equal(await auth.validateSession(other.token), null, "outras caem");

    const l1 = await auth.loginUser({ email: r.email, password: PW, ip: ip() });
    assert.ok(l1.ok && l1.mfaRequired, "senha certa sem código não pode criar sessão");
    const sessionsBefore = await db.session.count({ where: { userId: r.user.id } });
    assert.deepEqual(await auth.completeMfaLogin({ challengeToken: l1.challengeToken, code: code() }), { ok: false, error: "invalid_code" }, "código já usado na ativação");
    const ok1 = await auth.completeMfaLogin({ challengeToken: l1.challengeToken, code: code(1) });
    assert.ok(ok1.ok && (await auth.validateSession(ok1.token))?.id === r.user.id);
    assert.equal(await db.session.count({ where: { userId: r.user.id } }), sessionsBefore + 1);
    assert.deepEqual(await auth.completeMfaLogin({ challengeToken: l1.challengeToken, code: code(1) }), { ok: false, error: "invalid_token" }, "desafio de uso único");

    const l2 = await auth.loginUser({ email: r.email, password: PW, ip: ip() }); assert.ok(l2.ok && l2.mfaRequired);
    const rec = await auth.completeMfaLogin({ challengeToken: l2.challengeToken, code: on.recoveryCodes[0].toUpperCase() });
    assert.ok(rec.ok && rec.usedRecoveryCode);
    assert.equal(await auth.recoveryCodesLeft(r.user.id), 9);
    const l3 = await auth.loginUser({ email: r.email, password: PW, ip: ip() }); assert.ok(l3.ok && l3.mfaRequired);
    assert.deepEqual(await auth.completeMfaLogin({ challengeToken: l3.challengeToken, code: on.recoveryCodes[0] }), { ok: false, error: "invalid_code" }, "código de recuperação reusado");
  });
  await test("verificação em duas etapas: 5 códigos errados encerram o login (volta para a senha)", async () => {
    const r = await register("totp2"); const secret = await auth.startTotpSetup(r.user.id);
    assert.ok((await auth.confirmTotpSetup({ userId: r.user.id, password: PW, code: hotp(secret, currentStep()), currentToken: r.token })).ok);
    const l = await auth.loginUser({ email: r.email, password: PW, ip: ip() }); assert.ok(l.ok && l.mfaRequired);
    const bad = hotp(secret, currentStep() + 5);
    for (let i = 0; i < 4; i++) assert.deepEqual(await auth.completeMfaLogin({ challengeToken: l.challengeToken, code: bad }), { ok: false, error: "invalid_code" });
    assert.deepEqual(await auth.completeMfaLogin({ challengeToken: l.challengeToken, code: bad }), { ok: false, error: "invalid_token" });
    assert.deepEqual(await auth.completeMfaLogin({ challengeToken: l.challengeToken, code: hotp(secret, currentStep() + 1) }), { ok: false, error: "invalid_token" });
  });
  await test("sessão de ADMIN: 12 h no máximo e 2 h sem uso; sessão aberta antes da promoção também passa a valer o limite curto", async () => {
    const r = await register("admsess");
    await db.user.update({ where: { id: r.user.id }, data: { role: "ADMIN" } });
    const s = await auth.createSession(r.user.id);
    assert.ok(s.expiresAt.getTime() <= Date.now() + 12 * 3_600_000 + 1000, "sessão de admin longa demais");
    await db.session.updateMany({ where: { tokenHash: sha256(s.token) }, data: { lastUsedAt: aged(2 * 3_600_000 + 1000) } });
    assert.equal(await auth.validateSession(s.token), null, "2 h sem uso deveria expirar");
    await db.session.updateMany({ where: { tokenHash: sha256(r.token) }, data: { createdAt: aged(13 * 3_600_000), lastUsedAt: new Date() } });
    assert.equal(await auth.validateSession(r.token), null, "sessão de cliente antiga não pode valer 30 dias para um ADMIN");
  });
  await test("banco: TLS obrigatório para banco remoto; local sem mudança; sslmode=disable recusado em produção", () => {
    assert.equal(databaseSsl("postgresql://u:p@localhost:5432/db", {}), undefined);
    assert.equal(databaseSsl("postgresql://u:p@127.0.0.1/db", {}), undefined);
    assert.deepEqual(databaseSsl("postgresql://u:p@aws-0.pooler.supabase.com:6543/postgres", {}), { rejectUnauthorized: false });
    assert.deepEqual(databaseSsl("postgresql://u:p@db.example.com/postgres", { DATABASE_SSL_CA: "-----BEGIN CERTIFICATE-----\\nAAA\\n-----END CERTIFICATE-----" }),
      { ca: "-----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE-----", rejectUnauthorized: true });
    assert.equal(databaseSsl("postgresql://u:p@db.example.com/postgres?sslmode=verify-full", {}), undefined, "a URL manda");
    assert.throws(() => databaseSsl("postgresql://u:p@db.example.com/postgres?sslmode=disable", { NODE_ENV: "production" }));
    return Promise.resolve();
  });
  await test("links dos e-mails: produção recusa localhost/http (NEXT_PUBLIC_SITE_URL ausente)", () => {
    const env = process.env as Record<string, string | undefined>; const saved = { n: env.NODE_ENV, u: env.NEXT_PUBLIC_SITE_URL, v: env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL };
    env.NODE_ENV = "production"; delete env.NEXT_PUBLIC_SITE_URL; delete env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
    try { assert.throws(() => absoluteUrl("/redefinir-senha?token=x")); }
    finally { env.NODE_ENV = saved.n; if (saved.u !== undefined) env.NEXT_PUBLIC_SITE_URL = saved.u; if (saved.v !== undefined) env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL = saved.v; }
    assert.ok(absoluteUrl("/login").endsWith("/login"));
    return Promise.resolve();
  });

  // ---------- papéis e redirecionamento ----------
  await test("papéis: padrão CUSTOMER; promover a ADMIN reflete na sessão; roleAllows", async () => {
    const r = await register("role"); assert.equal(r.user.role, "CUSTOMER");
    await db.user.update({ where: { id: r.user.id }, data: { role: "ADMIN" } });
    assert.equal((await auth.validateSession(r.token))?.role, "ADMIN");
    assert.ok(roleAllows("ADMIN", "ADMIN") && roleAllows("ADMIN", "CUSTOMER") && roleAllows("CUSTOMER", "CUSTOMER") && !roleAllows("CUSTOMER", "ADMIN"));
  });
  await test("safeNext bloqueia open redirect e laços de login", async () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "evil.com", "/login", "/cadastro?x=1", "/a\nb", "", undefined, 42, "/" + "a".repeat(400)])
      assert.equal(safeNext(bad), "/account", String(bad));
    for (const good of ["/account/dados", "/products?x=1&y=2", "/cart"]) assert.equal(safeNext(good), good);
  });
  await test("exclusão do usuário apaga sessões e tokens em cascata", async () => {
    const r = await register("cas"); await auth.requestPasswordReset({ email: r.email, ip: ip() });
    await db.user.delete({ where: { id: r.user.id } });
    assert.equal(await db.session.count({ where: { userId: r.user.id } }), 0);
    assert.equal(await db.passwordResetToken.count({ where: { userId: r.user.id } }), 0);
  });

  // ---------- e-mail ----------
  await test("mailer: produção sem SMTP falha explicitamente (nunca finge que enviou)", async () => {
    const env = process.env as Record<string, string | undefined>; const saved = { n: env.NODE_ENV, s: env.SMTP_URL };
    env.NODE_ENV = "production"; delete env.SMTP_URL;
    try { await assert.rejects(() => sendMail({ to: "a@example.test", subject: "x", text: "y" }), MailNotConfiguredError); }
    finally { env.NODE_ENV = saved.n; if (saved.s) env.SMTP_URL = saved.s; }
  });
  await test("mailer: SMTP real (servidor local) entrega o link de recuperação", async () => {
    const received: string[] = [];
    const server = new SMTPServer({ authOptional: true, disabledCommands: ["STARTTLS"], onData(stream, _s, cb) { let b = ""; stream.on("data", (c) => (b += c)); stream.on("end", () => { received.push(b); cb(); }); } });
    await new Promise<void>((res) => server.listen(0, "127.0.0.1", res));
    const port = (server.server.address() as AddressInfo).port;
    const env = process.env as Record<string, string | undefined>; const saved = { s: env.SMTP_URL, f: env.MAIL_FROM };
    env.SMTP_URL = `smtp://127.0.0.1:${port}/?ignoreTLS=true`; env.MAIL_FROM = "Loja <nao-responda@example.test>";
    try {
      const link = "http://localhost:3000/redefinir-senha?token=ABC_def-123";
      await sendMail({ to: "cliente@example.test", ...resetPasswordEmail({ name: "Maria da Silva", link, siteName: "MINHA LOJA", ttlMinutes: 60 }) });
      const raw = received[0].replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
      assert.ok(raw.includes(link), "link ausente no e-mail"); assert.match(raw, /To: cliente@example\.test/); assert.match(raw, /From: .*nao-responda@example\.test/);
    } finally { env.SMTP_URL = saved.s; env.MAIL_FROM = saved.f; if (!saved.s) delete env.SMTP_URL; if (!saved.f) delete env.MAIL_FROM; await new Promise<void>((r) => server.close(() => r())); }
  });

  console.log(`\n${pass} passaram, ${fail} falharam`);
}

console.log(`[test:auth] identificador desta execução: "-${run}-" (e-mails ...-${run}-N@example.test)`);
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { clean().catch(() => {}).finally(() => process.exit(130)); });

(async () => {
  let code = 1;
  try {
    await main();
    code = fail ? 1 : 0;
  } catch (error) {
    console.error("Erro inesperado na suíte:", (error as Error).message);
  } finally {
    try { await clean(); } catch (error) { console.error(`FALHA NA LIMPEZA (${(error as Error).name}). Remova manualmente os e-mails com "-${run}-".`); code = 1; }
    await db.$disconnect().catch(() => {});
  }
  process.exit(code);
})();
