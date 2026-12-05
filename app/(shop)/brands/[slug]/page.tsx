import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { attempt, unavailableMetadata } from "@/lib/catalog-safe";
import { CatalogUnavailable } from "@/components/layout/CatalogUnavailable";
import { Suspense } from "react";
import { getBrand, getBrands, getCategories, getGoals, getProducts } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { CatalogView } from "@/components/catalog/CatalogView";
import { CatalogSkeleton } from "@/components/catalog/CatalogSkeleton";

export async function generateStaticParams() {
  return (await getBrands()).map((b) => ({ slug: b.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const result = await attempt(() => getBrand(slug));
  if (!result.ok) return unavailableMetadata;
  const brand = result.value;
  return brand ? { title: brand.name, description: `Produtos da marca ${brand.name}.` } : {};
}

async function BrandContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = await attempt(async () => {
    const brand = await getBrand(slug);
    if (!brand) return null;
    const [products, brands, categories, goals] = await Promise.all([getProducts(), getBrands(), getCategories(), getGoals()]);
    return { brand, products, brands, categories, goals };
  });
  if (!loaded.ok) return <CatalogUnavailable />;
  if (!loaded.value) notFound();
  const { brand, products, brands, categories, goals } = loaded.value;
  return (
    <Container>
      <Suspense fallback={<CatalogSkeleton />}>
        <CatalogView
          products={products}
          brands={brands}
          categories={categories}
          goals={goals}
          title={brand.name}
          description={`Produtos da marca ${brand.name} disponíveis na loja.`}
          fixedBrand={brand.slug}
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
export default function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback=<CatalogSkeleton />>
      <BrandContent params={params} />
    </Suspense>
  );
}
