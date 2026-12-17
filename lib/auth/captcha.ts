import "server-only";

/**
 * Verificação anti-robô (Cloudflare Turnstile: gratuito, sem quebra-cabeças para a maioria das pessoas).
 * Ativa quando NEXT_PUBLIC_TURNSTILE_SITE_KEY e TURNSTILE_SECRET_KEY estão definidos.
 *  - Sem as chaves: desligado (desenvolvimento/testes). Em produção registra um aviso no log, uma vez.
 *  - Cloudflare fora do ar ou resposta inválida: RECUSA (falha fechada).
 */
export const CAPTCHA_FIELD = "cf-turnstile-response";
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const captchaEnabled = () => Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

let warned = false;

export async function verifyCaptcha(token: string | null | undefined, ip: string): Promise<boolean> {
  if (!captchaEnabled()) {
    if (process.env.NODE_ENV === "production" && !warned) {
      warned = true;
      console.warn("[captcha] TURNSTILE_SECRET_KEY/NEXT_PUBLIC_TURNSTILE_SITE_KEY não configurados: cadastro e login sem proteção anti-robô.");
    }
    return true;
  }
  if (!token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token });
  if (ip !== "unknown" && !ip.includes("/")) body.set("remoteip", ip);
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5_000), cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    console.error(`[captcha] falha ao verificar: ${(error as Error).name}`);
    return false;
  }
}
