import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { attempt, unavailableMetadata } from "@/lib/catalog-safe";
import { CatalogUnavailable } from "@/components/layout/CatalogUnavailable";
import { Suspense } from "react";
import { getBrands, getCategories, getCategory, getGoals, getProducts } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { CatalogView } from "@/components/catalog/CatalogView";
import { CatalogSkeleton } from "@/components/catalog/CatalogSkeleton";

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const result = await attempt(() => getCategory(slug));
  if (!result.ok) return unavailableMetadata;
  const category = result.value;
  return category ? { title: category.name, description: category.description } : {};
}

async function CategoryContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = await attempt(async () => {
    const category = await getCategory(slug);
    if (!category) return null;
    const [products, brands, categories, goals] = await Promise.all([getProducts(), getBrands(), getCategories(), getGoals()]);
    return { category, products, brands, categories, goals };
  });
  if (!loaded.ok) return <CatalogUnavailable />;
  if (!loaded.value) notFound();
  const { category, products, brands, categories, goals } = loaded.value;
  return (
    <Container>
      <Suspense fallback={<CatalogSkeleton />}>
        <CatalogView
          products={products}
          brands={brands}
          categories={categories}
          goals={goals}
          title={category.name}
          description={category.description}
          fixedCategory={category.slug}
        />
      </Suspense>
    </Container>
  );
}

/**
 * `params` é lido DENTRO de <Suspense>. Fora dele, o build passa (os parâmetros vêm de generateStaticParams),
 * mas a REGENERAÇÃO em tempo de execução (revalidatePath, expiração do cache) falha com HTTP 500
 * (NEXT_STATIC_GEN_BAILOUT) porque `params` passa a contar como dado de runtime.
 */
export default function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback=<CatalogSkeleton />>
      <CategoryContent params={params} />
    </Suspense>
  );
}
