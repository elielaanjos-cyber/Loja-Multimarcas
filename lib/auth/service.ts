import "server-only";
import { isEnvAdminEmail } from "@/lib/auth/admin-emails";
import { Prisma, type UserRole } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import {
  ADMIN_SESSION_IDLE_MS,
  ADMIN_SESSION_MAX_AGE_MS,
  ADMIN_SESSION_TOUCH_INTERVAL_MS,
  MAX_SESSIONS_PER_USER,
  MFA_CHALLENGE_TTL_MS,
  MFA_MAX_ATTEMPTS,
  RESET_TOKEN_TTL_MS,
  SESSION_IDLE_MS,
  SESSION_MAX_AGE_MS,
  SESSION_TOUCH_INTERVAL_MS,
  VERIFY_TOKEN_TTL_MS,
} from "@/lib/auth/constants";
import { burnPasswordCheck, hashPassword, passwordPolicyError, verifyPassword } from "@/lib/auth/password";
import { clearAttempts, reserve } from "@/lib/auth/rate-limit";
import type { FieldErrors } from "@/lib/auth/schemas";
import { newToken, rateKey, sha256 } from "@/lib/auth/tokens";
import { decryptSecret, encryptSecret, hashRecoveryCode, matchTotp, newRecoveryCodes, newTotpSecret } from "@/lib/auth/totp";

/**
 * Regras de negócio de contas e sessões. Sem APIs do Next (cookies/redirect ficam em lib/auth/actions.ts),
 * para serem testáveis direto contra o PostgreSQL. Falhas ESPERADAS voltam como `{ ok: false }`;
 * falhas de infraestrutura (banco fora) propagam como exceção.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  createdAt: Date;
  /** O dono do e-mail já provou que recebe mensagens nele. */
  emailVerified: boolean;
  /** Verificação em duas etapas (app autenticador) ligada. */
  mfaEnabled: boolean;
}

export type AuthErrorCode =
  | "validation"
  | "invalid_credentials"
  | "rate_limited"
  | "email_taken"
  | "weak_password"
  | "invalid_token"
  | "invalid_code"
  | "wrong_current_password";

export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: AuthErrorCode; fieldErrors?: FieldErrors };

type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  createdAt: Date;
  emailVerifiedAt: Date | null;
  totpEnabledAt: Date | null;
};

const toAuthUser = (u: UserRow): AuthUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  createdAt: u.createdAt,
  emailVerified: u.emailVerifiedAt !== null,
  mfaEnabled: u.totpEnabledAt !== null,
});

// ---------- sessões ----------

/** Sessão nova. Administradores ganham sessões curtas (12 h no máximo, 2 h sem uso). */
export async function createSession(userId: string, userAgent?: string | null): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } });
  const token = newToken();
  const expiresAt = new Date(Date.now() + (user.role === "ADMIN" ? ADMIN_SESSION_MAX_AGE_MS : SESSION_MAX_AGE_MS));
  await db.session.create({
    data: { userId, tokenHash: sha256(token), expiresAt, userAgent: userAgent?.slice(0, 300) ?? null },
  });
  // Limita sessões simultâneas: remove as mais antigas além do máximo.
  const stale = await db.session.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    skip: MAX_SESSIONS_PER_USER,
    select: { id: true },
  });
  if (stale.length) await db.session.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
  return { token, expiresAt };
}

/** Valida o token do cookie contra o banco (a cada requisição). null = sem sessão válida. */
export async function validateSession(token: string | undefined | null): Promise<AuthUser | null> {
  if (!token || token.length > 200) return null;
  const db = getDb();
  const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!session) return null;
  const now = Date.now();
  const admin = session.user.role === "ADMIN";
  // Vale também para quem virou ADMIN com uma sessão de cliente já aberta: o limite curto é conferido aqui.
  const maxAge = admin ? ADMIN_SESSION_MAX_AGE_MS : SESSION_MAX_AGE_MS;
  const idle = admin ? ADMIN_SESSION_IDLE_MS : SESSION_IDLE_MS;
  const expired =
    session.expiresAt.getTime() <= now ||
    session.createdAt.getTime() + maxAge <= now ||
    session.lastUsedAt.getTime() + idle <= now;
  if (expired || !session.user.isActive) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  if (now - session.lastUsedAt.getTime() > (admin ? ADMIN_SESSION_TOUCH_INTERVAL_MS : SESSION_TOUCH_INTERVAL_MS)) {
    await db.session.update({ where: { id: session.id }, data: { lastUsedAt: new Date(now) } });
  }
  return toAuthUser(session.user);
}

export async function revokeSession(token: string | undefined | null): Promise<void> {
  if (!token) return;
  await getDb().session.deleteMany({ where: { tokenHash: sha256(token) } });
}

/** Revoga todas as sessões do usuário (opcionalmente preservando a atual). */
export async function revokeAllSessions(userId: string, exceptToken?: string | null): Promise<number> {
  const where = { userId, ...(exceptToken ? { NOT: { tokenHash: sha256(exceptToken) } } : {}) };
  return (await getDb().session.deleteMany({ where })).count;
}

/** Limpeza oportunista de dados vencidos. */
async function housekeeping() {
  const db = getDb();
  const now = new Date();
  await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.passwordResetToken.deleteMany({ where: { OR: [{ expiresAt: { lte: now } }, { usedAt: { not: null } }] } }),
    db.emailVerificationToken.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.loginChallenge.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.authRateLimit.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 2 * DAY) } } }),
    db.adminAuditLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 400 * DAY) } } }),
  ]);
}

// ---------- confirmação de e-mail ----------

async function issueVerificationToken(userId: string): Promise<string> {
  const db = getDb();
  const token = newToken();
  await db.$transaction([
    db.emailVerificationToken.deleteMany({ where: { userId } }), // só o link mais recente vale
    db.emailVerificationToken.create({ data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS) } }),
  ]);
  return token;
}

/**
 * Promove a ADMIN quem está em ADMIN_EMAILS, mas SÓ com e-mail confirmado (senão qualquer um que cadastrasse o e-mail
 * do dono antes dele viraria administrador). Devolve true quando promoveu agora.
 */
async function promoteIfEnvAdmin(user: { id: string; email: string; role: UserRole; emailVerifiedAt: Date | null }): Promise<boolean> {
  if (user.role === "ADMIN" || !user.emailVerifiedAt || !isEnvAdminEmail(user.email)) return false;
  await getDb().user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
  return true;
}

/** Novo link de confirmação para quem está logado e ainda não confirmou. Limite: 3 por hora por conta. */
export async function requestEmailVerification(userId: string): Promise<Result<{ mail: { to: string; name: string; token: string } | null }>> {
  const user = await getDb().user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) return { ok: false, error: "invalid_credentials" };
  if (user.emailVerifiedAt) return { ok: true, mail: null };
  const r = await reserve([{ key: rateKey("verify:user", userId), limit: 3, windowMs: HOUR }]);
  if (r.limited) return { ok: false, error: "rate_limited" };
  return { ok: true, mail: { to: user.email, name: user.name, token: await issueVerificationToken(user.id) } };
}

/** Confirma o e-mail pelo link (uso único). `promoted` = virou ADMIN agora (ADMIN_EMAILS). */
export async function verifyEmail(input: { token: string; ip: string }): Promise<Result<{ user: AuthUser; promoted: boolean }>> {
  const db = getDb();
  const r = await reserve([{ key: rateKey("verify-submit:ip", input.ip), limit: 20, windowMs: HOUR }]);
  if (r.limited) return { ok: false, error: "rate_limited" };
  const record = await db.emailVerificationToken.findUnique({ where: { tokenHash: sha256(input.token) }, include: { user: true } });
  if (!record || record.expiresAt.getTime() <= Date.now() || !record.user.isActive) return { ok: false, error: "invalid_token" };
  const [, user] = await db.$transaction([
    db.emailVerificationToken.deleteMany({ where: { userId: record.userId } }),
    db.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: record.user.emailVerifiedAt ?? new Date() } }),
  ]);
  const promoted = await promoteIfEnvAdmin(user);
  return { ok: true, promoted, user: toAuthUser(promoted ? { ...user, role: "ADMIN" } : user) };
}

// ---------- cadastro e login ----------

/**
 * Cria a conta SEM entrar: a resposta é a mesma exista o e-mail ou não (quem chama mostra "confira seu e-mail"),
 * para que o cadastro não revele quem é cliente. Nunca promove a ADMIN aqui (o e-mail ainda não foi confirmado).
 * `email_taken` só chega a quem chama para ele enviar o aviso "você já tem conta" ao dono do e-mail.
 */
export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  ip: string;
  userAgent?: string | null;
}): Promise<Result<{ user: AuthUser; verifyToken: string }> | { ok: false; error: "email_taken"; existing: { to: string; name: string } }> {
  const db = getDb();
  const r = await reserve([{ key: rateKey("register:ip", input.ip), limit: 10, windowMs: HOUR }]);
  if (r.limited) return { ok: false, error: "rate_limited" };

  const policy = passwordPolicyError(input.password, { email: input.email, name: input.name });
  if (policy) return { ok: false, error: "weak_password", fieldErrors: { password: [policy] } };

  const existing = await db.user.findUnique({ where: { email: input.email }, select: { email: true, name: true } });
  const taken = (u: { email: string; name: string }) => ({ ok: false as const, error: "email_taken" as const, existing: { to: u.email, name: u.name } });
  if (existing) {
    await burnPasswordCheck(input.password); // mesmo custo de tempo de um cadastro real
    return taken(existing);
  }

  let user;
  try {
    user = await db.user.create({ data: { name: input.name, email: input.email, passwordHash: await hashPassword(input.password) } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return taken({ email: input.email, name: input.name }); // corrida
    throw error;
  }
  return { ok: true, user: toAuthUser(user), verifyToken: await issueVerificationToken(user.id) };
}

type LoginOutcome =
  | { ok: true; mfaRequired: false; user: AuthUser; token: string; expiresAt: Date; promoted: boolean }
  | { ok: true; mfaRequired: true; challengeToken: string; expiresAt: Date }
  | { ok: false; error: AuthErrorCode };

/**
 * Login por senha. `device` = id de um navegador onde ESTA conta já entrou (cookie assinado, lib/auth/device.ts):
 * ele tem um limite de tentativas próprio, que quem ataca de outro lugar não consegue esgotar (o dono não é trancado
 * para fora por quem erra a senha dele de propósito). Navegadores desconhecidos: 5 erros por e-mail a cada 15 min.
 * Com verificação em duas etapas ligada, a senha certa NÃO cria sessão: devolve um desafio (falta o código).
 */
export async function loginUser(input: {
  email: string;
  password: string;
  ip: string;
  userAgent?: string | null;
  device?: string | null;
}): Promise<LoginOutcome> {
  const db = getDb();
  const ipKey = rateKey("login:ip", input.ip);
  const ownKey = input.device ? rateKey("login:device", input.device) : rateKey("login:email", input.email);
  // O limite vale para QUALQUER e-mail (existindo ou não): não vira indicador de "e-mail cadastrado".
  const slot = await reserve([
    { key: ownKey, limit: input.device ? 10 : 5, windowMs: 15 * MIN },
    { key: ipKey, limit: 20, windowMs: 15 * MIN },
  ]);
  if (slot.limited) return { ok: false, error: "rate_limited" };

  const user = await db.user.findUnique({ where: { email: input.email } });
  let valid = false;
  if (user && user.isActive) valid = await verifyPassword(user.passwordHash, input.password);
  else await burnPasswordCheck(input.password); // mesmo custo de tempo quando o usuário não existe

  if (!user || !valid) return { ok: false, error: "invalid_credentials" }; // a tentativa reservada fica contando
  await slot.release(); // senha certa não conta como tentativa
  await clearAttempts([ownKey]);

  if (user.totpEnabledAt) {
    const challengeToken = newToken();
    const expiresAt = new Date(Date.now() + MFA_CHALLENGE_TTL_MS);
    await db.loginChallenge.create({ data: { userId: user.id, tokenHash: sha256(challengeToken), expiresAt, userAgent: input.userAgent?.slice(0, 300) ?? null } });
    return { ok: true, mfaRequired: true, challengeToken, expiresAt };
  }
  return finishLogin(user, input.userAgent);
}

async function finishLogin(user: UserRow & { emailVerifiedAt: Date | null }, userAgent?: string | null) {
  const promoted = await promoteIfEnvAdmin(user);
  const updated = await getDb().user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const session = await createSession(user.id, userAgent);
  if (Math.random() < 0.1) void housekeeping().catch(() => {});
  return { ok: true as const, mfaRequired: false as const, user: toAuthUser(updated), promoted, ...session };
}

/**
 * Segunda etapa do login: código do app autenticador (ou um código de recuperação).
 * Limites: 5 códigos errados por login (depois pede a senha de novo) e, por conta, 5 a cada 15 min e 20 por dia.
 */
export async function completeMfaLogin(input: {
  challengeToken: string | null | undefined;
  code: string;
  userAgent?: string | null;
}): Promise<
  | { ok: true; user: AuthUser; token: string; expiresAt: Date; promoted: boolean; usedRecoveryCode: boolean }
  | { ok: false; error: "invalid_token" | "invalid_code" | "rate_limited" }
> {
  if (!input.challengeToken || input.challengeToken.length > 200) return { ok: false, error: "invalid_token" };
  const db = getDb();
  const challenge = await db.loginChallenge.findUnique({ where: { tokenHash: sha256(input.challengeToken) }, include: { user: true } });
  if (!challenge || challenge.expiresAt.getTime() <= Date.now() || !challenge.user.isActive || !challenge.user.totpEnabledAt) {
    return { ok: false, error: "invalid_token" };
  }
  const user = challenge.user;
  const slot = await reserve([
    { key: rateKey("mfa:user", user.id), limit: 5, windowMs: 15 * MIN },
    { key: rateKey("mfa:user:day", user.id), limit: 20, windowMs: DAY },
  ]);
  if (slot.limited) return { ok: false, error: "rate_limited" };

  const check = await checkSecondFactor(user, input.code);
  if (!check) {
    const attempts = challenge.attempts + 1;
    if (attempts >= MFA_MAX_ATTEMPTS) {
      await db.loginChallenge.deleteMany({ where: { id: challenge.id } });
      return { ok: false, error: "invalid_token" };
    }
    await db.loginChallenge.update({ where: { id: challenge.id }, data: { attempts } });
    return { ok: false, error: "invalid_code" };
  }
  await slot.release();
  // Uso único do desafio: se dois pedidos chegarem juntos, só quem apagar a linha entra.
  const consumed = await db.loginChallenge.deleteMany({ where: { id: challenge.id } });
  if (consumed.count === 0) return { ok: false, error: "invalid_token" };
  const done = await finishLogin(user, input.userAgent ?? challenge.userAgent);
  return { ...done, usedRecoveryCode: check === "recovery" };
}

/**
 * Confere o código TOTP (marcando o intervalo como usado, de forma atômica) ou um código de recuperação (que é
 * consumido). Devolve qual dos dois serviu, ou null.
 */
async function checkSecondFactor(
  user: { id: string; totpSecretEnc: string | null; totpLastStep: number | null; recoveryCodeHashes: string[] },
  code: string,
): Promise<"totp" | "recovery" | null> {
  const db = getDb();
  const trimmed = code.trim();
  if (/^\d{3}\s?\d{3}$/.test(trimmed)) {
    const secret = decryptSecret(user.totpSecretEnc);
    if (!secret) return null;
    const step = matchTotp(secret, trimmed, user.totpLastStep);
    if (step === null) return null;
    // Grava o intervalo só se ninguém usou este (ou um posterior) no meio tempo: impede reuso simultâneo.
    const won = await db.user.updateMany({
      where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return won.count === 1 ? "totp" : null;
  }
  if (trimmed.length < 8 || trimmed.length > 20) return null;
  const hash = hashRecoveryCode(trimmed);
  if (!user.recoveryCodeHashes.includes(hash)) return null;
  const remaining = user.recoveryCodeHashes.filter((h) => h !== hash);
  const won = await db.user.updateMany({ where: { id: user.id, recoveryCodeHashes: { has: hash } }, data: { recoveryCodeHashes: remaining } });
  return won.count === 1 ? "recovery" : null;
}

// ---------- verificação em duas etapas (configuração) ----------

/** Gera um segredo novo (ainda pendente) para a pessoa cadastrar no app. Devolve o segredo em base32. */
export async function startTotpSetup(userId: string): Promise<string> {
  const secret = newTotpSecret();
  await getDb().user.update({ where: { id: userId }, data: { totpPendingEnc: encryptSecret(secret) } });
  return secret;
}

/** Segredo pendente (para redesenhar o QR code), ou null. */
export async function pendingTotpSecret(userId: string): Promise<string | null> {
  const user = await getDb().user.findUnique({ where: { id: userId }, select: { totpPendingEnc: true, totpEnabledAt: true } });
  return user && !user.totpEnabledAt ? decryptSecret(user.totpPendingEnc) : null;
}

/**
 * Liga a verificação em duas etapas: exige a senha atual (um cookie roubado sozinho não basta) e um código válido do
 * app. Derruba as outras sessões e devolve os códigos de recuperação (mostrados uma única vez).
 */
export async function confirmTotpSetup(input: {
  userId: string;
  password: string;
  code: string;
  currentToken: string | null;
}): Promise<Result<{ recoveryCodes: string[] }>> {
  const db = getDb();
  const key = rateKey("mfa-setup:user", input.userId);
  const slot = await reserve([{ key, limit: 10, windowMs: 15 * MIN }]);
  if (slot.limited) return { ok: false, error: "rate_limited" };
  const user = await db.user.findUnique({ where: { id: input.userId } });
  if (!user || !user.isActive) return { ok: false, error: "invalid_credentials" };
  if (!(await verifyPassword(user.passwordHash, input.password))) {
    return { ok: false, error: "wrong_current_password", fieldErrors: { password: ["A senha está incorreta."] } };
  }
  const secret = decryptSecret(user.totpPendingEnc);
  if (!secret) return { ok: false, error: "invalid_token" };
  const step = matchTotp(secret, input.code, null);
  if (step === null) return { ok: false, error: "invalid_code", fieldErrors: { code: ["Código incorreto. Confira o horário do celular e tente o código novo."] } };

  const recoveryCodes = newRecoveryCodes();
  await db.user.update({
    where: { id: user.id },
    data: {
      totpSecretEnc: encryptSecret(secret),
      totpPendingEnc: null,
      totpEnabledAt: new Date(),
      totpLastStep: step,
      recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
    },
  });
  await clearAttempts([key]);
  await revokeAllSessions(user.id, input.currentToken);
  return { ok: true, recoveryCodes };
}

/** Desliga a verificação em duas etapas (senha + código). Para administradores, o painel fica bloqueado até religar. */
export async function disableTotp(input: { userId: string; password: string; code: string; currentToken: string | null }): Promise<Result> {
  const db = getDb();
  const slot = await reserve([{ key: rateKey("mfa-setup:user", input.userId), limit: 10, windowMs: 15 * MIN }]);
  if (slot.limited) return { ok: false, error: "rate_limited" };
  const user = await db.user.findUnique({ where: { id: input.userId } });
  if (!user || !user.isActive || !user.totpEnabledAt) return { ok: false, error: "invalid_credentials" };
  if (!(await verifyPassword(user.passwordHash, input.password))) {
    return { ok: false, error: "wrong_current_password", fieldErrors: { password: ["A senha está incorreta."] } };
  }
  if (!(await checkSecondFactor(user, input.code))) return { ok: false, error: "invalid_code", fieldErrors: { code: ["Código incorreto."] } };
  await db.user.update({
    where: { id: user.id },
    data: { totpSecretEnc: null, totpPendingEnc: null, totpEnabledAt: null, totpLastStep: null, recoveryCodeHashes: [] },
  });
  await revokeAllSessions(user.id, input.currentToken);
  return { ok: true };
}

/** Quantos códigos de recuperação ainda valem. */
export async function recoveryCodesLeft(userId: string): Promise<number> {
  const user = await getDb().user.findUnique({ where: { id: userId }, select: { recoveryCodeHashes: true } });
  return user?.recoveryCodeHashes.length ?? 0;
}

// ---------- recuperação de senha ----------

/**
 * Sempre devolve `ok: true`, exista a conta ou não (e mesmo se limitado): a resposta não revela nada.
 * `mail` só vem preenchido quando um e-mail deve ser realmente enviado.
 */
export async function requestPasswordReset(input: {
  email: string;
  ip: string;
}): Promise<{ ok: true; mail: { to: string; name: string; token: string } | null }> {
  const db = getDb();
  const slot = await reserve([
    { key: rateKey("reset:email", input.email), limit: 3, windowMs: HOUR },
    { key: rateKey("reset:ip", input.ip), limit: 10, windowMs: HOUR },
  ]);
  if (slot.limited) return { ok: true, mail: null };

  const user = await db.user.findUnique({ where: { email: input.email } });
  if (!user || !user.isActive) return { ok: true, mail: null };

  const token = newToken();
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }), // só o link mais recente vale
    db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
    }),
  ]);
  return { ok: true, mail: { to: user.email, name: user.name, token } };
}

/**
 * Redefine a senha pelo link do e-mail. Como só quem lê aquela caixa de e-mail tem o link, isto também CONFIRMA o
 * e-mail. Derruba todas as sessões: quem tivesse cadastrado o e-mail do dono antes dele perde o acesso aqui.
 * A verificação em duas etapas, se ligada, continua ligada (trocar a senha não a desliga).
 */
export async function resetPassword(input: { token: string; password: string; ip: string }): Promise<Result> {
  const db = getDb();
  const slot = await reserve([{ key: rateKey("reset-submit:ip", input.ip), limit: 10, windowMs: HOUR }]);
  if (slot.limited) return { ok: false, error: "rate_limited" };

  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(input.token) }, include: { user: true } });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now() || !record.user.isActive) {
    return { ok: false, error: "invalid_token" };
  }
  const policy = passwordPolicyError(input.password, { email: record.user.email, name: record.user.name });
  if (policy) return { ok: false, error: "weak_password", fieldErrors: { password: [policy] } }; // não consome o token

  const passwordHash = await hashPassword(input.password);
  await db.$transaction([
    db.user.update({
      where: { id: record.userId },
      data: { passwordHash, passwordChangedAt: new Date(), emailVerifiedAt: record.user.emailVerifiedAt ?? new Date() },
    }),
    db.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
    db.loginChallenge.deleteMany({ where: { userId: record.userId } }),
    db.session.deleteMany({ where: { userId: record.userId } }), // senha nova => todas as sessões antigas caem
  ]);
  return { ok: true };
}

// ---------- conta ----------

export async function updateProfile(userId: string, input: { name: string; phone: string | null }): Promise<AuthUser> {
  const user = await getDb().user.update({ where: { id: userId }, data: { name: input.name, phone: input.phone } });
  return toAuthUser(user);
}

export async function changePassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  currentToken: string | null;
}): Promise<Result> {
  const db = getDb();
  const key = rateKey("change:user", input.userId);
  const slot = await reserve([{ key, limit: 5, windowMs: 15 * MIN }]);
  if (slot.limited) return { ok: false, error: "rate_limited" };

  const user = await db.user.findUnique({ where: { id: input.userId } });
  if (!user || !user.isActive) return { ok: false, error: "invalid_credentials" };
  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
    return { ok: false, error: "wrong_current_password", fieldErrors: { currentPassword: ["A senha atual está incorreta."] } };
  }
  await slot.release();
  const policy = passwordPolicyError(input.newPassword, { email: user.email, name: user.name });
  if (policy) return { ok: false, error: "weak_password", fieldErrors: { newPassword: [policy] } };

  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.newPassword), passwordChangedAt: new Date() } });
  await clearAttempts([key]);
  await revokeAllSessions(user.id, input.currentToken); // derruba os outros dispositivos, mantém este
  return { ok: true };
}
