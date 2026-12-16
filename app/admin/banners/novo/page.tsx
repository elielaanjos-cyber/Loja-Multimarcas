import type { Metadata } from "next";
import Link from "next/link";
import { loadUser } from "@/lib/auth/dal";
import { one, type SearchParams } from "@/lib/admin/params";
import { BannerForm } from "@/components/admin/BannerForm";
import { AdminUnavailable, PageHeader } from "@/components/admin/ui";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Novo banner" };

export default async function NewBannerPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await loadUser("/admin/banners/novo", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  const placement = one((await searchParams).lugar) === "PROMO" ? "PROMO" : "HERO";
  return (
    <>
      <PageHeader title="Novo banner" actions={<Link href="/admin/banners" className={buttonClasses("outline")}>Voltar</Link>} />
      <BannerForm placement={placement} />
    </>
  );
}
