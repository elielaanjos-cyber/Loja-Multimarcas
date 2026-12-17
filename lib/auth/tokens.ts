import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Token opaco de 256 bits (cookie de sessão, link de recuperação/confirmação, login em duas etapas). */
export const newToken = () => randomBytes(32).toString("base64url");

/** Só o hash do token vai para o banco. */
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * Segredo da aplicação (HMAC das chaves de limite, assinatura do cookie de dispositivo, chave do TOTP).
 * Em produção AUTH_SECRET é obrigatório (sem ele, qualquer um poderia recalcular os hashes e forjar cookies).
 */
export function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET não está definido (obrigatório em produção). Gere com: openssl rand -base64 32");
  }
  return secret ?? "dev-only-insecure-secret";
}

/** HMAC-SHA256 com o segredo da aplicação, separado por finalidade. */
export const hmac = (purpose: string, value: string) => createHmac("sha256", authSecret()).update(`${purpose}:${value}`).digest("hex");

/** Chave de limitação de tentativas: HMAC de (finalidade, valor). E-mail e IP nunca ficam em claro no banco. */
export const rateKey = (purpose: string, value: string): string => hmac(purpose, value);

/** Comparação em tempo constante de duas strings (hex/base64url). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
