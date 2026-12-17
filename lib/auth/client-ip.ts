/**
 * IP do visitante para limitar tentativas, SEM confiar no que o próprio visitante escreve.
 *
 * O cabeçalho `X-Forwarded-For` é uma lista "cliente, proxy1, proxy2": cada proxy ACRESCENTA no fim o endereço de quem
 * se conectou a ele. O começo da lista pode ter sido escrito pelo atacante; só as últimas entradas foram escritas por
 * proxies nossos. Por isso pegamos a entrada que o proxy mais externo de confiança acrescentou:
 *   TRUSTED_PROXY_COUNT=1 (padrão): Vercel, ou um único nginx/Caddy na frente do app.
 *   TRUSTED_PROXY_COUNT=2: por exemplo Cloudflare na frente de um nginx.
 *   TRUSTED_PROXY_COUNT=0: app exposto direto, sem proxy (nenhum cabeçalho é confiável; todos caem no mesmo balde).
 *
 * IPv6 é agrupado por /64: um provedor entrega a cada cliente um bloco /64 inteiro, e trocar de endereço dentro dele
 * não pode virar um jeito de escapar do limite.
 */
export function clientIpFrom(get: (name: string) => string | null, trustedProxies = trustedProxyCount()): string {
  if (trustedProxies <= 0) return "unknown";
  const chain = (get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const candidate = chain.length ? chain[Math.max(0, chain.length - trustedProxies)] : get("x-real-ip")?.trim();
  return normalizeIp(candidate ?? "") ?? "unknown";
}

function trustedProxyCount(): number {
  const raw = process.env.TRUSTED_PROXY_COUNT;
  if (raw === undefined || raw === "") return 1;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 && n <= 10 ? n : 1;
}

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** IPv4 como está; IPv6 reduzido ao prefixo /64; qualquer outra coisa (texto inventado) => null. */
export function normalizeIp(raw: string): string | null {
  let ip = raw.trim().replace(/^\[|\]$/g, "");
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) ip = mapped[1];
  const v4 = IPV4.exec(ip);
  if (v4) return v4.slice(1).every((o) => Number(o) <= 255) ? ip : null;
  if (!/^[0-9a-f:]+$/i.test(ip) || !ip.includes(":") || ip.length > 45) return null;
  const halves = ip.toLowerCase().split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  const groups = [...head, ...Array(missing).fill("0"), ...tail];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
