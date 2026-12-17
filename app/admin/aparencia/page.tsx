import type { Metadata } from "next";
import { loadUser } from "@/lib/auth/dal";
import { loadSettings } from "@/lib/admin/content-service";
import { ContactForm, HomeTextsForm, IdentityForm, TopBarsForm } from "@/components/admin/SettingsForms";
import { AdminUnavailable, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Aparência e textos" };

export default async function AdminAppearancePage() {
  const user = await loadUser("/admin/aparencia", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  let settings;
  try {
    settings = await loadSettings();
  } catch (error) {
    console.error(`[admin] configurações indisponíveis: ${(error as Error).name}`);
    return <AdminUnavailable />;
  }
  return (
    <>
      <PageHeader title="Aparência e textos" description="Tudo o que aparece em volta dos produtos: nome, logotipo, cores, avisos do topo, contatos e textos da home. Cada quadro tem seu botão Salvar." />
      <div className="space-y-5">
        <IdentityForm settings={settings} />
        <TopBarsForm settings={settings} />
        <HomeTextsForm settings={settings} />
        <ContactForm settings={settings} />
      </div>
    </>
  );
}
