import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";

/** Token opaco de 256 bits (cookie de sessão, link de recuperação). */
export const newToken = () => randomBytes(32).toString("base64url");

/** Só o hash do token vai para o banco. */
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * Chave de limitação de tentativas: HMAC de (finalidade, valor). E-mail e IP nunca ficam em claro no banco.
 * Em produção AUTH_SECRET é obrigatório (sem ele, qualquer um poderia recalcular os hashes).
 */
export function rateKey(purpose: string, value: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET não está definido (obrigatório em produção). Gere com: openssl rand -base64 32");
  }
  return createHmac("sha256", secret ?? "dev-only-insecure-secret").update(`${purpose}:${value}`).digest("hex");
}
