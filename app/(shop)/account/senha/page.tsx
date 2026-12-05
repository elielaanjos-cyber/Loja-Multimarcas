import { PasswordForm } from "@/components/auth/AuthForms";
import { CatalogUnavailable } from "@/components/layout/CatalogUnavailable";
import { loadUser } from "@/lib/auth/dal";

export default async function PasswordPage() {
  const user = await loadUser("/account/senha");
  if (user === "unavailable") return <CatalogUnavailable />;
  return (
    <section aria-labelledby="senha" className="max-w-lg">
      <h2 id="senha" className="mb-4 text-lg font-bold">Alterar senha</h2>
      <PasswordForm />
    </section>
  );
}
