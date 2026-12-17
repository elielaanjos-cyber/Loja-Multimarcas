import Link from "next/link";
import { User } from "lucide-react";

export const accountItemClass =
  "relative flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-brand-foreground hover:bg-white/10 sm:px-3";

/**
 * Item de conta do cabeçalho. Presentacional: o estado (visitante/logado) vem de AccountLinkLive.
 * `label` pode ter duas linhas ("Entrar|ou criar conta"): a primeira em destaque.
 */
export function AccountLink({ href = "/account", label = "Minha conta", ariaLabel }: { href?: string; label?: string; ariaLabel?: string }) {
  const [first, second] = label.split("|");
  return (
    <Link href={href} className={accountItemClass} aria-label={ariaLabel ?? label.replace("|", " ")}>
      <User className="h-6 w-6 shrink-0" aria-hidden="true" />
      <span className="hidden max-w-32 text-left leading-tight lg:block">
        <span className="block truncate font-bold">{first}</span>
        {second && <span className="block truncate">{second}</span>}
      </span>
    </Link>
  );
}
