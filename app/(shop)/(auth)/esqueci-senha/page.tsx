import type { Metadata } from "next";
import { ForgotForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Recuperar senha", robots: { index: false, follow: false } };

export default function ForgotPage() {
  return (
    <>
      <h1 className="text-2xl font-extrabold">Recuperar senha</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">Informe o e-mail da conta e enviaremos um link para criar uma nova senha.</p>
      <ForgotForm />
    </>
  );
}
