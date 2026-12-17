import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
/** O site oficial é servido em https (NEXT_PUBLIC_SITE_URL, ou o domínio de produção na Vercel). */
const httpsSite = /^https:\/\//.test(process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? "https://" : ""));
/** Verificação anti-robô (Cloudflare Turnstile) usada no login/cadastro: lib/auth/captcha.ts. */
const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * Content-Security-Policy: diz ao navegador de onde a página pode carregar scripts, estilos, imagens e frames.
 * Se algum dia um texto malicioso escapar para o HTML, o navegador não carrega scripts de outros sites nem envia
 * formulários para fora. `'unsafe-inline'` em script-src é exigido pelo Next com páginas pré-renderizadas
 * (Partial Prerendering é incompatível com nonce; ver node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * Imagens: qualquer https (fotos cadastradas por URL no painel), nunca http.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${TURNSTILE}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${TURNSTILE}${isDev ? " ws: wss:" : ""}`,
  `frame-src ${TURNSTILE}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Qualquer recurso http:// vira https:// (só com o site em https: num teste local em http:// quebraria a página).
  ...(httpsSite ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Não anuncia "X-Powered-By: Next.js" (não ajuda ninguém além de quem procura alvos).
  poweredByHeader: false,
  // Binário nativo (Argon2id): não deve ser empacotado.
  serverExternalPackages: ["@node-rs/argon2"],
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      // HSTS: o navegador passa a usar SEMPRE https neste domínio por 2 anos (só em produção: localhost não tem https).
      ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
    ];
    return [
      { source: "/:path*", headers: security },
      // /media/<id> (imagens enviadas) já responde com uma CSP própria, mais restrita.
      { source: "/((?!media/).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
      // Telas de autenticação, conta e painel administrativo: nada de cache compartilhado/navegador.
      ...["/login", "/login/:path*", "/cadastro", "/esqueci-senha", "/redefinir-senha", "/verificar-email", "/account/:path*", "/admin/:path*"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      })),
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
