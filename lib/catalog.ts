import { cacheLife, cacheTag } from "next/cache";
import { CATALOG_CACHE_LIFE, CATALOG_FAILURE_LIFE, CATALOG_TAGS, productTag } from "@/lib/catalog-cache";
import { CatalogDataError, CatalogUnavailableError } from "@/lib/catalog-errors";
import * as queries from "@/lib/catalog-queries";
import type { Brand, Category, Goal, Product } from "@/types/product";

/**
 * Camada de acesso a dados do catálogo (PostgreSQL via Prisma): o ÚNICO ponto que a aplicação usa.
 * Cache Components: cada leitura usa `use cache` com tags de invalidação (lib/catalog-cache.ts).
 *
 * IMPORTANTE: as funções em cache NUNCA lançam. Um erro lançado dentro de um escopo `use cache` é
 * emitido no stream como erro fatal mesmo que o chamador o capture (observado no Next 16.4.3: o
 * render retomado do PPR ficava aberto para sempre). Por isso elas devolvem um `Outcome`; falhas
 * recebem vida de ~1 s (nunca ficam cacheadas) e o erro é lançado AQUI FORA, por `unwrap`.
 */
type Outcome<T> = { ok: true; value: T } | { ok: false; kind: "unavailable" | "data"; message: string };

async function settle<T>(load: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await load() };
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return { ok: false, kind: "unavailable", message: error.message };
    if (error instanceof CatalogDataError) return { ok: false, kind: "data", message: error.message };
    throw error; // bug inesperado: deixa estourar
  }
}

function unwrap<T>(outcome: Outcome<T>): T {
  if (outcome.ok) return outcome.value;
  throw outcome.kind === "data" ? new CatalogDataError(outcome.message) : new CatalogUnavailableError(outcome.message);
}

async function cachedBrands(): Promise<Outcome<Brand[]>> {
  "use cache";
  const r = await settle(queries.queryBrands);
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.brands); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
export async function getBrands(): Promise<Brand[]> {
  return unwrap(await cachedBrands());
}

async function cachedCategories(): Promise<Outcome<Category[]>> {
  "use cache";
  const r = await settle(queries.queryCategories);
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.categories); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
export async function getCategories(): Promise<Category[]> {
  return unwrap(await cachedCategories());
}

/** Lista fixa de objetivos (sem tabela própria; não toca o banco). */
export async function getGoals(): Promise<Goal[]> {
  return queries.queryGoals();
}

async function cachedBrand(slug: string): Promise<Outcome<Brand | undefined>> {
  "use cache";
  const r = await settle(() => queries.queryBrand(slug));
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.brands); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
export async function getBrand(slug: string): Promise<Brand | undefined> {
  return unwrap(await cachedBrand(slug));
}

async function cachedCategory(slug: string): Promise<Outcome<Category | undefined>> {
  "use cache";
  const r = await settle(() => queries.queryCategory(slug));
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.categories); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
export async function getCategory(slug: string): Promise<Category | undefined> {
  return unwrap(await cachedCategory(slug));
}

async function cachedProducts(): Promise<Outcome<Product[]>> {
  "use cache";
  const r = await settle(queries.queryProducts);
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.products); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
export async function getProducts(): Promise<Product[]> {
  return unwrap(await cachedProducts());
}

async function cachedProductBySlug(slug: string): Promise<Outcome<Product | undefined>> {
  "use cache";
  const r = await settle(() => queries.queryProductBySlug(slug));
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.products, productTag(slug)); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  return unwrap(await cachedProductBySlug(slug));
}

async function cachedRelated(productId: string, brandSlug: string, categorySlug: string, limit: number): Promise<Outcome<Product[]>> {
  "use cache";
  const r = await settle(() => queries.queryRelatedProducts(productId, brandSlug, categorySlug, limit));
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.products); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
/** Assinatura preservada; a chave de cache usa só valores primitivos (não o objeto inteiro). */
export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  return unwrap(await cachedRelated(product.id, product.brandSlug, product.categorySlug, limit));
}

async function cachedSlugManifest(): Promise<Outcome<Awaited<ReturnType<typeof queries.querySlugManifest>>>> {
  "use cache";
  const r = await settle(queries.querySlugManifest);
  if (r.ok) { cacheLife(CATALOG_CACHE_LIFE); cacheTag(CATALOG_TAGS.all, CATALOG_TAGS.slugs); } else cacheLife(CATALOG_FAILURE_LIFE);
  return r;
}
/** Slugs válidos, para o manifesto consultado pelo proxy. */
export async function getSlugManifest() {
  return unwrap(await cachedSlugManifest());
}
