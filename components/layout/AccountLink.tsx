import Link from "next/link";
import { User } from "lucide-react";

export const accountItemClass =
  "relative flex flex-col items-center gap-0.5 rounded-md px-2 py-1.5 text-[11px] font-medium text-ink hover:bg-surface-muted sm:px-3";

/** Item de conta do cabeçalho. Presentacional: o estado (visitante/logado) vem de AccountLinkLive. */
export function AccountLink({ href = "/account", label = "Minha conta", ariaLabel }: { href?: string; label?: string; ariaLabel?: string }) {
  return (
    <Link href={href} className={accountItemClass} aria-label={ariaLabel ?? label}>
      <User className="h-6 w-6" aria-hidden="true" />
      <span className="hidden max-w-24 truncate lg:inline">{label}</span>
    </Link>
  );
}
