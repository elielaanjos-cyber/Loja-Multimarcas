import { ProfileForm } from "@/components/auth/AuthForms";
import { CatalogUnavailable } from "@/components/layout/CatalogUnavailable";
import { loadUser } from "@/lib/auth/dal";

export default async function ProfilePage() {
  const user = await loadUser("/account/dados");
  if (user === "unavailable") return <CatalogUnavailable />;
  return (
    <section aria-labelledby="dados" className="max-w-lg">
      <h2 id="dados" className="mb-4 text-lg font-bold">Dados pessoais</h2>
      <ProfileForm name={user.name} email={user.email} phone={user.phone ?? ""} />
    </section>
  );
}
