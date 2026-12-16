import type { Metadata } from "next";
import { categoryIconKeys } from "@/lib/admin/category-icons";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryAdminCategories } from "@/lib/admin/queries";
import { setCategoryActiveAction } from "@/lib/admin/actions";
import { ActionButton } from "@/components/admin/ActionButton";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { deleteCategoryAction } from "@/lib/admin/content-actions";
import { CategoryForm } from "@/components/admin/BrandCategoryForms";
import { ActiveBadge, AdminUnavailable, Card, EmptyState, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Categorias" };

export default async function AdminCategoriesPage() {
  const user = await loadUser("/admin/categorias", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  let categories;
  try {
    categories = await queryAdminCategories();
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  return (
    <>
      <PageHeader title="Categorias" description="Categorias sem produtos podem ser excluídas; as que têm produtos podem ser desativadas. Uma categoria inativa oculta seus produtos na loja. O ícone vem de uma lista fixa (o modelo não tem imagem de categoria)." />
      <Card title="Nova categoria" className="mb-5"><CategoryForm icons={categoryIconKeys} /></Card>
      {categories.length === 0 ? (
        <EmptyState title="Nenhuma categoria cadastrada">Cadastre a primeira acima.</EmptyState>
      ) : (
        <div className="space-y-3">
          {categories.map((c) => (
            <details key={c.id} className="rounded-lg border border-line bg-surface">
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="font-semibold">{c.name}</span>
                <span className="text-xs text-ink-muted">/{c.slug}</span>
                <span className="text-xs text-ink-muted">ordem {c.sortOrder} · {c.productCount} produto(s)</span>
                <ActiveBadge active={c.isActive} />
              </summary>
              <div className="space-y-4 border-t border-line p-4">
                <CategoryForm category={c} icons={categoryIconKeys} />
                <ActionButton action={setCategoryActiveAction} fields={{ id: c.id, active: c.isActive ? "0" : "1" }}>{c.isActive ? "Desativar categoria" : "Ativar categoria"}</ActionButton>
                {c.productCount === 0 && <ConfirmAction action={deleteCategoryAction} fields={{ id: c.id }} label="Excluir categoria" question="Excluir esta categoria?" className="ml-2" />}
              </div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}
