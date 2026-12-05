import type { Metadata } from "next";
import Link from "next/link";
import { goals } from "@/data/categories";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryBrandOptions, queryCategoryOptions } from "@/lib/admin/queries";
import { ProductForm } from "@/components/admin/ProductForm";
import { AdminUnavailable, EmptyState, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  const user = await loadUser("/admin/produtos/novo", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  let brands, categories;
  try {
    [brands, categories] = await Promise.all([queryBrandOptions(), queryCategoryOptions()]);
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  return (
    <>
      <PageHeader title="Novo produto" description="Preencha os dados reais do produto e da primeira variante. Depois de salvar, adicione os demais tamanhos e sabores." />
      {brands.length === 0 || categories.length === 0 ? (
        <EmptyState title="Cadastre uma marca e uma categoria primeiro">
          Todo produto precisa de marca e categoria: <Link href="/admin/marcas" className="font-semibold underline">marcas</Link> · <Link href="/admin/categorias" className="font-semibold underline">categorias</Link>.
        </EmptyState>
      ) : (
        <ProductForm mode="create" brands={brands} categories={categories} goals={goals} />
      )}
    </>
  );
}
