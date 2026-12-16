import type { Metadata } from "next";
import { loadUser } from "@/lib/auth/dal";
import { loadSettings } from "@/lib/admin/content-service";
import { PagesForm } from "@/components/admin/SettingsForms";
import { AdminUnavailable, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Páginas" };

export default async function AdminPagesPage() {
  const user = await loadUser("/admin/paginas", "ADMIN");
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
      <PageHeader title="Páginas institucionais" description="Textos das páginas do rodapé (Sobre nós, trocas, políticas…). Escreva normalmente; o site cuida da formatação." />
      <PagesForm settings={settings} />
    </>
  );
}
