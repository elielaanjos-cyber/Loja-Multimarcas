"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminNavItems, isNavActive, titleForPath } from "@/components/admin/nav-items";

/** Links do menu com o item atual destacado. Fica sob <Suspense> (usePathname em rota dinâmica). */
export function AdminNavLinks({ onDark = false }: { onDark?: boolean }) {
  const pathname = usePathname();
  return <NavList pathname={pathname} onDark={onDark} />;
}

function NavList({ pathname, onDark }: { pathname: string | null; onDark: boolean }) {
  return (
    <nav aria-label="Painel administrativo">
      <ul className="flex flex-col gap-1">
        {adminNavItems.map((item) => {
          const active = pathname !== null && isNavActive(item, pathname);
          const Icon = item.icon;
          const base = "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold";
          const tone = onDark
            ? active ? "bg-white/15 text-white" : "text-zinc-300 hover:bg-white/10 hover:text-white"
            : active ? "bg-brand text-brand-foreground" : "text-ink hover:bg-surface-muted";
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={active ? "page" : undefined} className={`${base} ${tone}`}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Mesmo menu sem destaque (fallback do Suspense: não depende da rota). */
export function AdminNavStatic({ onDark = false }: { onDark?: boolean }) {
  return <NavList pathname={null} onDark={onDark} />;
}

export function AdminTitle() {
  return <h1 className="truncate text-base font-bold sm:text-lg">{titleForPath(usePathname())}</h1>;
}
