import type { Metadata } from "next";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryAdminBrands } from "@/lib/admin/queries";
import { setBrandActiveAction } from "@/lib/admin/actions";
import { ActionButton } from "@/components/admin/ActionButton";
import { BrandForm } from "@/components/admin/BrandCategoryForms";
import { ActiveBadge, AdminUnavailable, Card, EmptyState, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Marcas" };

export default async function AdminBrandsPage() {
  const user = await loadUser("/admin/marcas", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  let brands;
  try {
    brands = await queryAdminBrands();
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  return (
    <>
      <PageHeader title="Marcas" description="Marcas vinculadas a produtos não são apagadas: desative-as. Uma marca inativa oculta seus produtos na loja." />
      <Card title="Nova marca" className="mb-5"><BrandForm /></Card>
      {brands.length === 0 ? (
        <EmptyState title="Nenhuma marca cadastrada">Cadastre a primeira acima.</EmptyState>
      ) : (
        <div className="space-y-3">
          {brands.map((b) => (
            <details key={b.id} className="rounded-lg border border-line bg-surface">
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="font-semibold">{b.name}</span>
                <span className="text-xs text-ink-muted">/{b.slug}</span>
                <span className="text-xs text-ink-muted">{b.productCount} produto(s)</span>
                <ActiveBadge active={b.isActive} />
              </summary>
              <div className="space-y-4 border-t border-line p-4">
                <BrandForm brand={b} />
                <ActionButton action={setBrandActiveAction} fields={{ id: b.id, active: b.isActive ? "0" : "1" }}>{b.isActive ? "Desativar marca" : "Ativar marca"}</ActionButton>
              </div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}
