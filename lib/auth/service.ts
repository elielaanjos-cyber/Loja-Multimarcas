import "server-only";
import { isEnvAdminEmail } from "@/lib/auth/admin-emails";
import { Prisma, type UserRole } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import {
  MAX_SESSIONS_PER_USER,
  RESET_TOKEN_TTL_MS,
  SESSION_IDLE_MS,
  SESSION_MAX_AGE_MS,
  SESSION_TOUCH_INTERVAL_MS,
} from "@/lib/auth/constants";
import { burnPasswordCheck, hashPassword, passwordPolicyError, verifyPassword } from "@/lib/auth/password";
import { clearAttempts, isLimited, recordAttempt } from "@/lib/auth/rate-limit";
import type { FieldErrors } from "@/lib/auth/schemas";
import { newToken, rateKey, sha256 } from "@/lib/auth/tokens";

/**
 * Regras de negócio de contas e sessões. Sem APIs do Next (cookies/redirect ficam em lib/auth/actions.ts),
 * para serem testáveis direto contra o PostgreSQL. Falhas ESPERADAS voltam como `{ ok: false }`;
 * falhas de infraestrutura (banco fora) propagam como exceção.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  createdAt: Date;
}

export type AuthErrorCode =
  | "validation"
  | "invalid_credentials"
  | "rate_limited"
  | "email_taken"
  | "weak_password"
  | "invalid_token"
  | "wrong_current_password";

export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: AuthErrorCode; fieldErrors?: FieldErrors };

const toAuthUser = (u: { id: string; name: string; email: string; phone: string | null; role: UserRole; createdAt: Date }): AuthUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  createdAt: u.createdAt,
});

// ---------- sessões ----------

export async function createSession(userId: string, userAgent?: string | null): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS);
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
  const expired = session.expiresAt.getTime() <= now || session.lastUsedAt.getTime() + SESSION_IDLE_MS <= now;
  if (expired || !session.user.isActive) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  if (now - session.lastUsedAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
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
    db.authRateLimit.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * HOUR) } } }),
  ]);
}

// ---------- cadastro e login ----------

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  ip: string;
  userAgent?: string | null;
}): Promise<Result<{ user: AuthUser; token: string; expiresAt: Date }>> {
  const db = getDb();
  const ipKey = rateKey("register:ip", input.ip);
  if (await isLimited([{ key: ipKey, limit: 10, windowMs: HOUR }])) return { ok: false, error: "rate_limited" };
  await recordAttempt([ipKey]);

  const policy = passwordPolicyError(input.password, { email: input.email, name: input.name });
  if (policy) return { ok: false, error: "weak_password", fieldErrors: { password: [policy] } };

  const taken: Result<never> = {
    ok: false,
    error: "email_taken",
    fieldErrors: { email: ["Este e-mail já está cadastrado. Entre ou recupere a senha."] },
  };
  if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) return taken;

  let user;
  try {
    user = await db.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        lastLoginAt: new Date(),
        ...(isEnvAdminEmail(input.email) ? { role: "ADMIN" as const } : {}),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return taken; // corrida entre dois cadastros
    throw error;
  }
  const session = await createSession(user.id, input.userAgent);
  return { ok: true, user: toAuthUser(user), ...session };
}

export async function loginUser(input: {
  email: string;
  password: string;
  ip: string;
  userAgent?: string | null;
}): Promise<Result<{ user: AuthUser; token: string; expiresAt: Date }>> {
  const db = getDb();
  const emailKey = rateKey("login:email", input.email);
  const ipKey = rateKey("login:ip", input.ip);
  // O limite vale para QUALQUER e-mail (existindo ou não): não vira indicador de "e-mail cadastrado".
  if (await isLimited([{ key: emailKey, limit: 5, windowMs: 15 * MIN }, { key: ipKey, limit: 20, windowMs: 15 * MIN }])) {
    return { ok: false, error: "rate_limited" };
  }

  const user = await db.user.findUnique({ where: { email: input.email } });
  let valid = false;
  if (user && user.isActive) valid = await verifyPassword(user.passwordHash, input.password);
  else await burnPasswordCheck(input.password); // mesmo custo de tempo quando o usuário não existe

  if (!user || !valid) {
    await recordAttempt([emailKey, ipKey]);
    return { ok: false, error: "invalid_credentials" };
  }
  await clearAttempts([emailKey]);
  const promote = user.role !== "ADMIN" && isEnvAdminEmail(user.email);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), ...(promote ? { role: "ADMIN" as const } : {}) } });
  if (promote) user.role = "ADMIN";
  const session = await createSession(user.id, input.userAgent);
  if (Math.random() < 0.1) void housekeeping().catch(() => {});
  return { ok: true, user: toAuthUser(user), ...session };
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
  const emailKey = rateKey("reset:email", input.email);
  const ipKey = rateKey("reset:ip", input.ip);
  if (await isLimited([{ key: emailKey, limit: 3, windowMs: HOUR }, { key: ipKey, limit: 10, windowMs: HOUR }])) {
    return { ok: true, mail: null };
  }
  await recordAttempt([emailKey, ipKey]);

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

export async function resetPassword(input: { token: string; password: string; ip: string }): Promise<Result> {
  const db = getDb();
  const ipKey = rateKey("reset-submit:ip", input.ip);
  if (await isLimited([{ key: ipKey, limit: 10, windowMs: HOUR }])) return { ok: false, error: "rate_limited" };
  await recordAttempt([ipKey]);

  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(input.token) }, include: { user: true } });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now() || !record.user.isActive) {
    return { ok: false, error: "invalid_token" };
  }
  const policy = passwordPolicyError(input.password, { email: record.user.email, name: record.user.name });
  if (policy) return { ok: false, error: "weak_password", fieldErrors: { password: [policy] } }; // não consome o token

  const passwordHash = await hashPassword(input.password);
  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { passwordHash, passwordChangedAt: new Date() } }),
    db.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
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
  if (await isLimited([{ key, limit: 5, windowMs: 15 * MIN }])) return { ok: false, error: "rate_limited" };

  const user = await db.user.findUnique({ where: { id: input.userId } });
  if (!user || !user.isActive) return { ok: false, error: "invalid_credentials" };
  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
    await recordAttempt([key]);
    return { ok: false, error: "wrong_current_password", fieldErrors: { currentPassword: ["A senha atual está incorreta."] } };
  }
  const policy = passwordPolicyError(input.newPassword, { email: user.email, name: user.name });
  if (policy) return { ok: false, error: "weak_password", fieldErrors: { newPassword: [policy] } };

  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.newPassword), passwordChangedAt: new Date() } });
  await clearAttempts([key]);
  await revokeAllSessions(user.id, input.currentToken); // derruba os outros dispositivos, mantém este
  return { ok: true };
}
