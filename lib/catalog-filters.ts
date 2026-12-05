import { normalizeText } from "@/lib/format";
import { getPricing } from "@/lib/pricing";
import type { Product } from "@/types/product";

export type SortKey = "relevance" | "price-asc" | "price-desc" | "discount" | "name";

export const sortOptions: { value: SortKey; label: string }[] = [
  { value: "relevance", label: "Relevância" },
  { value: "price-asc", label: "Menor preço" },
  { value: "price-desc", label: "Maior preço" },
  { value: "discount", label: "Maiores descontos" },
  { value: "name", label: "Nome (A-Z)" },
];

export interface CatalogFilters {
  q: string;
  brands: string[];
  categories: string[];
  goals: string[];
  min?: number;
  max?: number;
  onSale: boolean;
  bestSeller: boolean;
  flavors: string[];
  sizes: string[];
  page: number;
  sort: SortKey;
}

export const PAGE_SIZE = 12;

/** Rótulos de tamanho/peso de um produto (variações; ou o peso quando não há variação de tamanho). */
export function productSizeLabels(p: Pick<Product, "sizes" | "weight">): string[] {
  return p.sizes.length ? p.sizes.map((s) => s.label) : p.weight ? [p.weight] : [];
}

interface ParamsLike {
  get(key: string): string | null;
  getAll(key: string): string[];
}

function toNumber(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function parseFilters(params: ParamsLike): CatalogFilters {
  const sort = params.get("sort") as SortKey | null;
  return {
    q: params.get("q")?.trim() ?? "",
    brands: params.getAll("brand"),
    categories: params.getAll("category"),
    goals: params.getAll("goal"),
    min: toNumber(params.get("min")),
    max: toNumber(params.get("max")),
    onSale: params.get("sale") === "1",
    bestSeller: params.get("best") === "1",
    flavors: params.getAll("flavor"),
    sizes: params.getAll("size"),
    page: Math.max(1, Math.floor(Number(params.get("pg"))) || 1),
    sort: sortOptions.some((o) => o.value === sort) ? (sort as SortKey) : "relevance",
  };
}

function searchText(p: Product): string {
  return normalizeText(
    [p.name, p.brand.name, p.category.name, p.weight ?? "", ...p.flavors, ...p.tags].join(" "),
  );
}

export function filterProducts(products: Product[], f: CatalogFilters): Product[] {
  const tokens = normalizeText(f.q).split(/\s+/).filter(Boolean);
  return products.filter((p) => {
    const { current, hasSale } = getPricing(p);
    if (tokens.length && !tokens.every((t) => searchText(p).includes(t))) return false;
    if (f.brands.length && !f.brands.includes(p.brandSlug)) return false;
    if (f.categories.length && !f.categories.includes(p.categorySlug)) return false;
    if (f.goals.length && !f.goals.some((g) => p.goals.includes(g))) return false;
    if (f.min !== undefined && current < f.min) return false;
    if (f.max !== undefined && current > f.max) return false;
    if (f.onSale && !hasSale) return false;
    if (f.bestSeller && !p.bestSeller) return false;
    if (f.flavors.length && !p.flavors.some((x) => f.flavors.includes(x))) return false;
    if (f.sizes.length && !productSizeLabels(p).some((x) => f.sizes.includes(x))) return false;
    return true;
  });
}

export function sortProducts(products: Product[], f: CatalogFilters): Product[] {
  const list = [...products];
  switch (f.sort) {
    case "price-asc":
      return list.sort((a, b) => getPricing(a).current - getPricing(b).current);
    case "price-desc":
      return list.sort((a, b) => getPricing(b).current - getPricing(a).current);
    case "discount":
      return list.sort((a, b) => getPricing(b).discountPercent - getPricing(a).discountPercent);
    case "name":
      return list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    default: {
      // Relevância: mais vendidos primeiro; a ordem do catálogo desempata.
      const tokens = normalizeText(f.q).split(/\s+/).filter(Boolean);
      const score = (p: Product) =>
        (p.bestSeller ? 2 : 0) +
        tokens.filter((t) => normalizeText(p.name).includes(t)).length * 3;
      return list.sort((a, b) => score(b) - score(a));
    }
  }
}
