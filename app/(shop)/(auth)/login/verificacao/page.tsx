import type { Metadata } from "next";
import Link from "next/link";
import { MfaLoginForm } from "@/components/auth/AuthForms";
import { safeNext } from "@/lib/auth/redirect";
import { readMfaToken } from "@/lib/auth/session-cookie";

export const metadata: Metadata = { title: "Verificação em duas etapas", robots: { index: false, follow: false } };

/** Segunda etapa do login (a senha já conferiu). Sem o cookie do desafio, volta para o login. */
export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const target = safeNext((await searchParams).next);
  if (!(await readMfaToken())) {
    return (
      <>
        <h1 className="text-2xl font-extrabold">Entre novamente</h1>
        <p className="mt-2 text-sm text-ink-muted">O tempo para digitar o código acabou ou o login não foi iniciado neste navegador.</p>
        <Link href={`/login?next=${encodeURIComponent(target)}`} className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">Ir para o login</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-extrabold">Verificação em duas etapas</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">Abra o app autenticador no celular e digite o código desta conta.</p>
      <MfaLoginForm next={target} />
    </>
  );
}
