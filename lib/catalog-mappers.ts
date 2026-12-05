import type { Prisma } from "@/generated/prisma/client";
import { CatalogDataError } from "@/lib/catalog-errors";
import type { Brand, Category, NutritionInfo, Product, SizeOption } from "@/types/product";

/** Formato de leitura de um produto: relações + variações ativas em ordem. */
export const productInclude = {
  brand: true,
  category: true,
  variants: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
} satisfies Prisma.ProductInclude;

/** Somente itens ativos, com marca e categoria ativas. */
export const activeProductWhere = {
  isActive: true,
  brand: { isActive: true },
  category: { isActive: true },
} satisfies Prisma.ProductWhereInput;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export function toBrand(row: { slug: string; name: string }): Brand {
  return { slug: row.slug, name: row.name };
}

export function toCategory(row: { slug: string; name: string; description: string | null; icon: string | null }): Category {
  return { slug: row.slug, name: row.name, description: row.description ?? "", icon: row.icon ?? "package" };
}

function parseNutrition(value: Prisma.JsonValue | null, slug: string): NutritionInfo | null {
  if (value === null) return null;
  const v = value as { servingSize?: unknown; rows?: unknown };
  const valid =
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof v.servingSize === "string" &&
    Array.isArray(v.rows) &&
    v.rows.every((r) => typeof r?.name === "string" && typeof r?.amount === "string");
  if (!valid) throw new CatalogDataError(`Produto "${slug}": informação nutricional com formato inválido.`);
  return value as unknown as NutritionInfo;
}

/**
 * Converte o registro do Prisma no `Product` que a interface já consome.
 * - Dinheiro: Decimal -> number só aqui, na borda (a UI só exibe; checkout futuro deve usar Decimal).
 * - Variações (tamanho x sabor) -> `sizes` (com preço) e `flavors`. O preço é por TAMANHO: se uma
 *   variação futura tiver preço diferente por sabor dentro do mesmo tamanho, vale a primeira.
 * - Preço de vitrine = variação padrão (`isDefault`), senão a primeira.
 */
export function toProduct(row: ProductRow): Product {
  if (row.variants.length === 0) {
    throw new CatalogDataError(`Produto "${row.slug}" (${row.id}) não possui variações ativas.`);
  }
  const sizes = new Map<string, SizeOption>();
  const flavors: string[] = [];
  for (const v of row.variants) {
    if (v.size && !sizes.has(v.size)) {
      sizes.set(v.size, {
        label: v.size,
        price: v.price.toNumber(),
        ...(v.salePrice !== null ? { salePrice: v.salePrice.toNumber() } : {}),
      });
    }
    if (v.flavor && !flavors.includes(v.flavor)) flavors.push(v.flavor);
  }
  const base = row.variants.find((v) => v.isDefault) ?? row.variants[0];
  // Estoque do produto: só é conhecido quando TODAS as variações têm estoque informado.
  const stock = row.variants.every((v) => v.stock !== null)
    ? row.variants.reduce((sum, v) => sum + (v.stock ?? 0), 0)
    : null;

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brandSlug: row.brand.slug,
    categorySlug: row.category.slug,
    description: row.description,
    images: row.images,
    price: base.price.toNumber(),
    ...(base.salePrice !== null ? { salePrice: base.salePrice.toNumber() } : {}),
    stock,
    rating:
      row.ratingAverage !== null && row.ratingCount !== null
        ? { average: row.ratingAverage.toNumber(), count: row.ratingCount }
        : null,
    ...(row.weight ? { weight: row.weight } : {}),
    flavors,
    sizes: [...sizes.values()],
    goals: row.goals,
    tags: row.tags,
    nutrition: parseNutrition(row.nutrition, row.slug),
    ingredients: row.ingredients,
    usage: row.usage,
    installments: null, // sem dados reais de parcelamento no banco: a UI não exibe parcelas
    bestSeller: row.bestSeller,
    brand: toBrand(row.brand),
    category: toCategory(row.category),
  };
}
