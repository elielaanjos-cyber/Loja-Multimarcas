import { Suspense } from "react";
import Link from "next/link";
import { LogOut, Menu, Store } from "lucide-react";
import { getSiteSettings } from "@/lib/site/content";
import { logoutAction } from "@/lib/auth/actions";
import { AdminIdentity } from "@/components/admin/AdminIdentity";
import { AdminNavLinks, AdminNavStatic, AdminTitle } from "@/components/admin/AdminNav";

const sideLink = "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold text-zinc-300 hover:bg-white/10 hover:text-white";

async function Brand() {
  const { name } = await getSiteSettings();
  return (
    <div className="px-5 py-5">
      <p className="text-lg font-black tracking-[0.12em] text-white">{name}</p>
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Painel administrativo</p>
    </div>
  );
}

/**
 * Moldura do painel: barra lateral fixa (desktop), menu em <details> (mobile; sem JavaScript) e cabeçalho com título,
 * identificação do administrador, link para a loja e saída. Visual próprio (escuro/neutro), mesmos tokens da loja.
 */
export function AdminShell({ user, children }: { user: { name: string; email: string }; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface-muted lg:flex">
      <aside className="hidden w-60 shrink-0 flex-col bg-brand lg:sticky lg:top-0 lg:flex lg:h-screen">
        <Brand />
        <div className="flex-1 overflow-y-auto px-3">
          <Suspense fallback={<AdminNavStatic onDark />}>
            <AdminNavLinks onDark />
          </Suspense>
        </div>
        <div className="space-y-1 border-t border-white/10 p-3">
          <Link href="/" className={sideLink}><Store className="h-4 w-4" aria-hidden="true" />Voltar à loja</Link>
          <form action={logoutAction}>
            <button type="submit" className={sideLink}><LogOut className="h-4 w-4" aria-hidden="true" />Sair</button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6">
          <details className="group relative lg:hidden">
            <summary className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-md border border-line hover:bg-surface-muted" aria-label="Abrir menu do painel">
              <Menu className="h-5 w-5" aria-hidden="true" />
            </summary>
            <div className="absolute left-0 top-11 z-40 w-64 rounded-lg border border-line bg-surface p-2 shadow-lg">
              <Suspense fallback={<AdminNavStatic />}>
                <AdminNavLinks />
              </Suspense>
              <div className="mt-2 space-y-1 border-t border-line pt-2">
                <Link href="/" className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold hover:bg-surface-muted"><Store className="h-4 w-4" aria-hidden="true" />Voltar à loja</Link>
                <form action={logoutAction}>
                  <button type="submit" className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold hover:bg-surface-muted"><LogOut className="h-4 w-4" aria-hidden="true" />Sair</button>
                </form>
              </div>
            </div>
          </details>

          <Suspense fallback={<span className="h-6 w-28 animate-pulse rounded bg-surface-muted" />}>
            <AdminTitle />
          </Suspense>

          <div className="ml-auto flex items-center gap-3">
            <AdminIdentity name={user.name} email={user.email} />
            <Link href="/" className="hidden items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm font-semibold hover:bg-surface-muted sm:inline-flex">
              <Store className="h-4 w-4" aria-hidden="true" />Ver loja
            </Link>
            <form action={logoutAction} className="hidden lg:block">
              <button type="submit" className="rounded-md px-3 py-1.5 text-sm font-semibold text-sale hover:bg-accent-soft">Sair</button>
            </form>
          </div>
        </header>
        <main id="conteudo" className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
