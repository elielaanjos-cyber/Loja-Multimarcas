import "server-only";
import { siteConfig } from "@/data/site";

export class SiteUrlNotConfiguredError extends Error {
  readonly name = "SiteUrlNotConfiguredError";
}

const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/;

/**
 * Link absoluto para e-mails (recuperação de senha, confirmação de e-mail). Em produção recusa:
 *  - endereço não configurado (sem NEXT_PUBLIC_SITE_URL e fora da Vercel): o link iria para http://localhost;
 *  - http:// para um domínio de verdade (o token do link trafegaria sem criptografia).
 * (http://localhost definido de propósito continua valendo: testes locais do build de produção.)
 */
export function absoluteUrl(path: string): string {
  const base = new URL(siteConfig.url);
  if (process.env.NODE_ENV === "production") {
    const configured = Boolean(process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL);
    if (!configured) throw new SiteUrlNotConfiguredError("NEXT_PUBLIC_SITE_URL não está configurado com o endereço https:// do site.");
    if (base.protocol !== "https:" && !LOCAL.test(base.hostname)) throw new SiteUrlNotConfiguredError("NEXT_PUBLIC_SITE_URL precisa começar com https://.");
  }
  return new URL(path, base).toString();
}
