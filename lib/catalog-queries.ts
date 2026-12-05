import "server-only";
import { goals as goalList } from "@/data/categories";
import { getDb } from "@/lib/db";
import { CatalogDataError, CatalogUnavailableError } from "@/lib/catalog-errors";
import { activeProductWhere, productInclude, toBrand, toCategory, toProduct } from "@/lib/catalog-mappers";
import type { Brand, Category, Goal, Product } from "@/types/product";

/**
 * Consultas puras ao PostgreSQL (sem APIs do Next). O cache fica em lib/catalog.ts.
 * Qualquer falha do banco vira CatalogUnavailableError (nunca "não encontrado").
 * Logamos só o tipo/código do erro, nunca a mensagem (ela pode conter host/usuário).
 */
async function run<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof CatalogUnavailableError || error instanceof CatalogDataError) throw error;
    const code = (error as { code?: string }).code ?? "n/a";
    console.error(`[catalog] falha em ${operation}: ${(error as Error).name} (code=${code})`);
    const hint =
      process.env.NODE_ENV === "production"
        ? ""
        : " Verifique se o PostgreSQL está no ar e se DATABASE_URL está correta (docs: README > Banco de dados).";
    // Sem `cause` de propósito: a mensagem original do driver traz host/porta e o Next a imprime no log.
    throw new CatalogUnavailableError(`Catálogo indisponível (${operation}).${hint}`);
  }
}

/** Mapeia a lista pulando (e registrando) registros incompletos, em vez de derrubar o catálogo inteiro. */
function mapAll(rows: Parameters<typeof toProduct>[0][]): Product[] {
  const out: Product[] = [];
  for (const row of rows) {
    try {
      out.push(toProduct(row));
    } catch (error) {
      if (!(error instanceof CatalogDataError)) throw error;
      console.warn(`[catalog] produto ignorado: ${error.message}`);
    }
  }
  return out;
}

export const queryBrands = (): Promise<Brand[]> =>
  run("brands", async () => (await getDb().brand.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] })).map(toBrand));

export const queryCategories = (): Promise<Category[]> =>
  run("categories", async () =>
    (await getDb().category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] })).map(toCategory),
  );

/** Objetivos são uma lista fixa (sem tabela própria); ver README. */
export const queryGoals = async (): Promise<Goal[]> => goalList;

export const queryBrand = (slug: string): Promise<Brand | undefined> =>
  run("brand", async () => {
    const row = await getDb().brand.findFirst({ where: { slug, isActive: true } });
    return row ? toBrand(row) : undefined;
  });

export const queryCategory = (slug: string): Promise<Category | undefined> =>
  run("category", async () => {
    const row = await getDb().category.findFirst({ where: { slug, isActive: true } });
    return row ? toCategory(row) : undefined;
  });

export const queryProducts = (): Promise<Product[]> =>
  run("products", async () =>
    mapAll(await getDb().product.findMany({ where: activeProductWhere, include: productInclude, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] })),
  );

export const queryProductBySlug = (slug: string): Promise<Product | undefined> =>
  run("product", async () => {
    const row = await getDb().product.findFirst({ where: { slug, ...activeProductWhere }, include: productInclude });
    return row ? toProduct(row) : undefined; // CatalogDataError se estiver incompleto (não vira 404)
  });

/** Mesma categoria primeiro (ordem do catálogo), depois mesma marca em outras categorias. */
export const queryRelatedProducts = (
  productId: string,
  brandSlug: string,
  categorySlug: string,
  limit: number,
): Promise<Product[]> =>
  run("related", async () => {
    const rows = await getDb().product.findMany({
      where: {
        ...activeProductWhere,
        id: { not: productId },
        OR: [{ category: { slug: categorySlug } }, { brand: { slug: brandSlug } }],
      },
      include: productInclude,
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    const all = mapAll(rows);
    const sameCategory = all.filter((p) => p.categorySlug === categorySlug);
    const sameBrand = all.filter((p) => p.brandSlug === brandSlug && p.categorySlug !== categorySlug);
    return [...sameCategory, ...sameBrand].slice(0, limit);
  });

/** Apenas slugs (leve): alimenta o manifesto do proxy. */
export const querySlugManifest = (): Promise<{ products: string[]; categories: string[]; brands: string[] }> =>
  run("slugs", async () => {
    const db = getDb();
    const [products, categories, brands] = await Promise.all([
      db.product.findMany({ where: activeProductWhere, select: { slug: true } }),
      db.category.findMany({ where: { isActive: true }, select: { slug: true } }),
      db.brand.findMany({ where: { isActive: true }, select: { slug: true } }),
    ]);
    return {
      products: products.map((p) => p.slug),
      categories: categories.map((c) => c.slug),
      brands: brands.map((b) => b.slug),
    };
  });
