"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/auth/actions";

const items = [
  { href: "/account", label: "Resumo" },
  { href: "/account/dados", label: "Dados pessoais" },
  { href: "/account/senha", label: "Alterar senha" },
  { href: "/account/seguranca", label: "Segurança" },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Minha conta">
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1">
        {items.map((i) => {
          const active = pathname === i.href;
          return (
            <li key={i.href} className="shrink-0">
              <Link href={i.href} aria-current={active ? "page" : undefined} className={`block rounded-md px-3 py-2 text-sm font-semibold ${active ? "bg-brand text-brand-foreground" : "hover:bg-surface-muted"}`}>
                {i.label}
              </Link>
            </li>
          );
        })}
        <li className="shrink-0">
          <form action={logoutAction}>
            <button type="submit" className="w-full rounded-md px-3 py-2 text-left text-sm font-semibold text-sale hover:bg-accent-soft">Sair</button>
          </form>
        </li>
      </ul>
    </nav>
  );
}
