/** Aceita apenas caminhos internos ("/algo"). Bloqueia open redirect: //evil.com, /\evil.com, https://..., javascript:. */
export function safeNext(value: unknown, fallback = "/account"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 300) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  try {
    const url = new URL(value, "http://internal.invalid");
    if (url.origin !== "http://internal.invalid") return fallback;
  } catch {
    return fallback;
  }
  // Não volta para as telas de autenticação (evita laços).
  if (/^\/(login|cadastro|esqueci-senha|redefinir-senha|verificar-email)(\/|\?|$)/.test(value)) return fallback;
  return value;
}
