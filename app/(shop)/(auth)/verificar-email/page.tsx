import type { Metadata } from "next";
import Link from "next/link";
import { VerifyEmailForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Confirmar e-mail", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token || token.length < 10 || token.length > 200) {
    return (
      <>
        <h1 className="text-2xl font-extrabold">Link inválido</h1>
        <p className="mt-2 text-sm text-ink-muted">Este link de confirmação é inválido ou expirou. Entre na sua conta para pedir um novo.</p>
        <Link href="/login" className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">Ir para o login</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-extrabold">Confirmar e-mail</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">Clique no botão para confirmar que este e-mail é seu.</p>
      <VerifyEmailForm token={token} />
    </>
  );
}
