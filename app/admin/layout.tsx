import { Suspense } from "react";
import type { Metadata } from "next";
import { loadUser } from "@/lib/auth/dal";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminUnavailable } from "@/components/admin/ui";

export const metadata: Metadata = {
  title: { default: "Painel administrativo", template: "%s | Painel" },
  robots: { index: false, follow: false },
};

/**
 * Guarda de ADMIN ANTES de renderizar a moldura: um visitante ou CUSTOMER é redirecionado sem que o HTML do painel
 * (menu, rótulos) seja sequer enviado. Layouts NÃO re-executam a cada navegação interna, então isto NÃO substitui a
 * guarda de cada página (`loadUser(path, "ADMIN")`) nem a de cada Server Action (`requireAdmin()`): é defesa em profundidade.
 * Lê o cookie de sessão e o banco (dinâmico), por isso fica sob <Suspense> (Cache Components).
 */
async function AdminGate({ children }: { children: React.ReactNode }) {
  const user = await loadUser("/admin", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  return (
    <AdminShell user={{ name: user.name, email: user.email }}>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" aria-busy="true" />}>{children}</Suspense>
    </AdminShell>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface-muted" aria-busy="true" />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
