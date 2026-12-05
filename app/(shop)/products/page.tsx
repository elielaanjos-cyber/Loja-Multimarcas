import type { Metadata } from "next";
import { Suspense } from "react";
import { getBrands, getCategories, getGoals, getProducts } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { CatalogView } from "@/components/catalog/CatalogView";
import { CatalogSkeleton } from "@/components/catalog/CatalogSkeleton";

export const metadata: Metadata = {
  title: "Todos os produtos",
  description: "Catálogo completo de suplementos e produtos esportivos de diversas marcas.",
};

export default async function ProductsPage() {
  const [products, brands, categories, goals] = await Promise.all([getProducts(), getBrands(), getCategories(), getGoals()]);
  return (
    <Container>
      <Suspense fallback={<CatalogSkeleton />}>
        <CatalogView products={products} brands={brands} categories={categories} goals={goals} title="Todos os produtos" />
      </Suspense>
    </Container>
  );
}
