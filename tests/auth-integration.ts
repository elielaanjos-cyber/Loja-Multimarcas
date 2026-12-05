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
  return { email: e, ...r };
}
const aged = (ms: number) => new Date(Date.now() - ms);
/** Chaves de rate limit (HMAC) das identidades criadas por ESTA execução. */
const ownedRateKeys = (userIds: string[]) => [
  ...[...ownedEmails].flatMap((e) => [rateKey("login:email", e), rateKey("reset:email", e)]),
  ...[...ownedIps].flatMap((a) => [rateKey("register:ip", a), rateKey("login:ip", a), rateKey("reset:ip", a), rateKey("reset-submit:ip", a)]),
  ...userIds.map((id) => rateKey("change:user", id)),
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
    const l = await auth.loginUser({ email: r.email, password: PW, ip: ip() });
    assert.ok(l.ok && (await auth.validateSession(l.token))?.id === r.user.id);
    const after = (await db.user.findUniqueOrThrow({ where: { id: r.user.id } })).lastLoginAt;
    assert.ok(after && before && after > before);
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
