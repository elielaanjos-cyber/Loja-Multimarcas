import "server-only";
import { randomBytes } from "node:crypto";
import { hmac, safeEqual } from "@/lib/auth/tokens";

/**
 * "Dispositivo conhecido" (técnica da OWASP contra bloqueio de conta por terceiros).
 * Depois de um login certo, o navegador recebe um cookie assinado e ligado àquele e-mail. Nos próximos logins:
 *  - navegador conhecido: limite próprio de tentativas, que um atacante em outro lugar NÃO consegue esgotar;
 *  - navegador desconhecido: limite por e-mail (5 erros em 15 min).
 * Assim, quem erra a senha de propósito para travar o dono só trava navegadores desconhecidos; o do dono continua entrando.
 */
export function newDeviceCookie(email: string): string {
  const nonce = randomBytes(16).toString("base64url");
  return `${nonce}.${hmac("device", `${email}|${nonce}`)}`;
}

/** Id estável do dispositivo (o nonce) se o cookie for válido PARA ESTE e-mail; senão null. */
export function verifyDeviceCookie(value: string | null | undefined, email: string): string | null {
  if (!value || value.length > 200) return null;
  const [nonce, sig] = value.split(".");
  if (!nonce || !sig) return null;
  return safeEqual(sig, hmac("device", `${email}|${nonce}`)) ? nonce : null;
}
