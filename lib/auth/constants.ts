/** Constantes de autenticação (seguras para o proxy e para o cliente: sem imports de servidor). */
const DAY = 24 * 60 * 60 * 1000;

/** Em produção o prefixo __Host- exige Secure, Path=/ e nenhum Domain: o cookie não pode ser sobrescrito por subdomínios. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-session" : "session";
export const SESSION_MAX_AGE_MS = 30 * DAY; // validade absoluta
export const SESSION_IDLE_MS = 14 * DAY; // sem uso por tanto tempo => expira
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000; // grava lastUsedAt no máximo 1x/hora
export const MAX_SESSIONS_PER_USER = 10;
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
