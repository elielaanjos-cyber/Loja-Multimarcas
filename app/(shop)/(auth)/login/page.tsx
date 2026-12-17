import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/AuthForms";
import { getAuthState } from "@/lib/auth/dal";
import { safeNext } from "@/lib/auth/redirect";

export const metadata: Metadata = { title: "Entrar", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; verificado?: string }> }) {
  const { next, reset, verificado } = await searchParams;
  const target = safeNext(next);
  if ((await getAuthState()).status === "authenticated") redirect(target);
  return (
    <>
      <h1 className="text-2xl font-extrabold">Entrar</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">Acesse sua conta para ver seus dados.</p>
      {reset === "1" && <p role="status" className="mb-4 rounded-md border border-line bg-surface-muted px-3 py-2 text-sm font-medium">Senha redefinida. Entre com a nova senha.</p>}
      {verificado === "1" && <p role="status" className="mb-4 rounded-md border border-line bg-surface-muted px-3 py-2 text-sm font-medium">E-mail confirmado. Agora é só entrar.</p>}
      <LoginForm next={target} />
    </>
  );
}
