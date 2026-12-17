import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { attempt, unavailableMetadata } from "@/lib/catalog-safe";
import { CatalogUnavailable } from "@/components/layout/CatalogUnavailable";
import { getProductBySlug, getProducts, getRelatedProducts } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { Rating } from "@/components/ui/Rating";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductPurchase } from "@/components/product/ProductPurchase";
import { ProductGrid } from "@/components/product/ProductGrid";
import type { NutritionInfo } from "@/types/product";

export async function generateStaticParams() {
  return (await getProducts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const result = await attempt(() => getProductBySlug(slug));
  if (!result.ok) return unavailableMetadata;
  const product = result.value;
  if (!product) return {};
  return {
    title: `${product.name} ${product.brand.name}`,
    description: product.description,
    openGraph: { title: `${product.name} ${product.brand.name}`, description: product.description },
  };
}

function InfoSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="scroll-mt-44 border-t border-line py-6">
      <h2 id={id} className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

const missing = (message: string) => (
  <p className="text-sm text-ink-muted">{message} Consulte o rótulo do fabricante.</p>
);

function NutritionTable({ info }: { info: NutritionInfo }) {
  return (
    <div className="overflow-x-auto">
      <p className="mb-2 text-sm text-ink-muted">
        Porção: {info.servingSize}
        {info.servingsPerContainer && ` · Porções por embalagem: ${info.servingsPerContainer}`}
      </p>
      <table className="w-full max-w-lg text-sm">
        <thead>
          <tr className="border-b border-line text-left"><th className="py-2">Nutriente</th><th>Quantidade</th><th>%VD</th></tr>
        </thead>
        <tbody>
          {info.rows.map((r) => (
            <tr key={r.name} className="border-b border-line"><td className="py-2">{r.name}</td><td>{r.amount}</td><td>{r.dailyValue ?? "—"}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = await attempt(async () => {
    const product = await getProductBySlug(slug);
    return { product, related: product ? await getRelatedProducts(product) : [] };
  });
  if (!loaded.ok) return <CatalogUnavailable />;
  const { product, related } = loaded.value;
  if (!product) notFound();

  return (
    <Container className="py-6 pb-28 lg:pb-6">
      <nav aria-label="Você está em" className="mb-5 text-sm text-ink-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:underline">Início</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href={`/categories/${product.category.slug}`} className="hover:underline">{product.category.name}</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-8 rounded-xl bg-surface p-4 shadow-sm sm:p-6 lg:grid-cols-2">
        <ProductGallery name={product.name} images={product.images} icon={product.category.icon} />
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-ink-muted">
            <Link href={`/brands/${product.brand.slug}`} className="hover:text-accent hover:underline">{product.brand.name}</Link>
          </p>
          <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
            {product.name}
            {product.weight && <span className="font-normal text-ink-muted"> · {product.weight.replace(/ /g, "\u00A0")}</span>}
          </h1>
          <div className="mt-2"><Rating rating={product.rating} /></div>
          <div className="mt-6"><ProductPurchase product={product} /></div>
        </div>
      </div>

      <nav aria-label="Seções do produto" className="mt-10">
        <ul className="flex flex-wrap gap-2">
          {[["descricao", "Descrição"], ["nutricao", "Informações nutricionais"], ["ingredientes", "Ingredientes"], ["uso", "Modo de uso"]].map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="block rounded-full border border-line bg-surface px-4 py-1.5 text-sm font-semibold hover:border-brand">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-4 rounded-xl bg-surface px-4 shadow-sm sm:px-6">
        <InfoSection id="descricao" title="Descrição"><p className="max-w-3xl text-ink-muted">{product.description}</p></InfoSection>
        <InfoSection id="nutricao" title="Informações nutricionais">
          {product.nutrition ? <NutritionTable info={product.nutrition} /> : missing("Informação nutricional ainda não cadastrada para este produto.")}
        </InfoSection>
        <InfoSection id="ingredientes" title="Ingredientes">
          {product.ingredients ? <p className="max-w-3xl text-ink-muted">{product.ingredients}</p> : missing("Lista de ingredientes ainda não cadastrada para este produto.")}
        </InfoSection>
        <InfoSection id="uso" title="Recomendações de uso">
          {product.usage ? <p className="max-w-3xl text-ink-muted">{product.usage}</p> : missing("Modo de uso ainda não cadastrado para este produto.")}
        </InfoSection>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="relacionados" className="mt-8">
          <h2 id="relacionados" className="mb-5 text-xl font-extrabold">Produtos relacionados</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </Container>
  );
}

/**
 * `params` é lido DENTRO de <Suspense>. Fora dele, o build passa (os parâmetros vêm de generateStaticParams),
 * mas a REGENERAÇÃO em tempo de execução (revalidatePath, expiração do cache) falha com HTTP 500
 * (NEXT_STATIC_GEN_BAILOUT) porque `params` passa a contar como dado de runtime.
 */
export default function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback=<div className="mx-auto h-96 w-full max-w-7xl animate-pulse rounded-lg bg-surface-muted" aria-busy="true" />>
      <ProductContent params={params} />
    </Suspense>
  );
}
