import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryAdminBanner } from "@/lib/admin/content-queries";
import { deleteBannerAction } from "@/lib/admin/content-actions";
import { BannerForm } from "@/components/admin/BannerForm";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { AdminUnavailable, PageHeader } from "@/components/admin/ui";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Editar banner" };

export default async function EditBannerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await loadUser(`/admin/banners/${encodeURIComponent(id)}`, "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  let banner;
  try {
    banner = await queryAdminBanner(id);
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  if (!banner) notFound();
  return (
    <>
      <PageHeader
        title="Editar banner"
        actions={
          <>
            <Link href="/admin/banners" className={buttonClasses("outline")}>Voltar</Link>
            <ConfirmAction action={deleteBannerAction} fields={{ id: banner.id, back: "1" }} label="Excluir banner" question="Excluir este banner?" />
          </>
        }
      />
      <BannerForm banner={banner} />
    </>
  );
}
