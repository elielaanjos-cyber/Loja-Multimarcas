import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/AuthForms";
import { getAuthState } from "@/lib/auth/dal";
import { safeNext } from "@/lib/auth/redirect";

export const metadata: Metadata = { title: "Criar conta", robots: { index: false, follow: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const target = safeNext((await searchParams).next);
  if ((await getAuthState()).status === "authenticated") redirect(target);
  return (
    <>
      <h1 className="text-2xl font-extrabold">Criar conta</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">Leva menos de um minuto.</p>
      <RegisterForm next={target} />
    </>
  );
}
