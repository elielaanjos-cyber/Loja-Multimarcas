import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Redefinir senha", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token || token.length > 200) {
    return (
      <>
        <h1 className="text-2xl font-extrabold">Link inválido</h1>
        <p className="mt-2 text-sm text-ink-muted">Este link de recuperação é inválido ou expirou.</p>
        <Link href="/esqueci-senha" className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">Pedir um novo link</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-extrabold">Redefinir senha</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">Escolha uma nova senha para a sua conta.</p>
      <ResetForm token={token} />
    </>
  );
}
