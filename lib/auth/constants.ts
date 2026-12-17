/** Constantes de autenticação (seguras para o proxy e para o cliente: sem imports de servidor). */
const DAY = 24 * 60 * 60 * 1000;

/** Em produção o prefixo __Host- exige Secure, Path=/ e nenhum Domain: o cookie não pode ser sobrescrito por subdomínios. */
const PROD = process.env.NODE_ENV === "production";
export const SESSION_COOKIE = PROD ? "__Host-session" : "session";
/** Login em duas etapas em andamento (senha certa, falta o código do app autenticador). */
export const MFA_COOKIE = PROD ? "__Host-mfa" : "mfa";
/** Navegador onde a conta já entrou antes (lib/auth/device.ts). */
export const DEVICE_COOKIE = PROD ? "__Host-device" : "device";
export const DEVICE_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;
export const SESSION_MAX_AGE_MS = 30 * DAY; // validade absoluta
export const SESSION_IDLE_MS = 14 * DAY; // sem uso por tanto tempo => expira
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000; // grava lastUsedAt no máximo 1x/hora
export const MAX_SESSIONS_PER_USER = 10;
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora
export const VERIFY_TOKEN_TTL_MS = 2 * DAY; // link de confirmação de e-mail
export const MFA_CHALLENGE_TTL_MS = 10 * 60 * 1000; // tempo para digitar o código depois da senha
export const MFA_MAX_ATTEMPTS = 5; // códigos errados por login antes de pedir a senha de novo

/**
 * Sessões de ADMINISTRADOR são bem mais curtas: um computador esquecido aberto ou um cookie roubado vale pouco tempo.
 * (Clientes continuam com 30 dias / 14 dias sem uso.)
 */
export const ADMIN_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 horas no máximo
export const ADMIN_SESSION_IDLE_MS = 2 * 60 * 60 * 1000; // 2 horas sem usar => sai
export const ADMIN_SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
