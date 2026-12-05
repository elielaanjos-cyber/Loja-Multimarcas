import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { getDb } from "@/lib/db";
import { INVENTORY_PAGE_SIZE, LOW_STOCK_THRESHOLD, PRODUCTS_PAGE_SIZE } from "@/lib/admin/constants";
import { productStockStatus, type ProductStockStatus, type StockStatus, stockStatus } from "@/lib/admin/stock";

/**
 * Consultas ADMINISTRATIVAS ao PostgreSQL. Diferenças deliberadas em relação a lib/catalog-queries.ts (público):
 *  - enxergam registros INATIVOS (produtos, marcas, categorias, variantes);
 *  - NÃO usam cache (`use cache`): uma alteração precisa aparecer na hora para quem administra;
 *  - não lançam CatalogDataError para produtos sem variantes (o painel precisa listá-los para corrigir).
 * O acesso ao banco continua centralizado em `getDb()`. Falha do banco vira CatalogUnavailableError (sem host/usuário).
 */
async function run<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof CatalogUnavailableError) throw error;
    const code = (error as { code?: string }).code ?? "n/a";
    console.error(`[admin] falha em ${operation}: ${(error as Error).name} (code=${code})`);
    throw new CatalogUnavailableError(`Painel indisponível (${operation}).`);
  }
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

function paginate<T>(items: T[], total: number, page: number, pageSize: number): Page<T> {
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

const toNumber = (d: { toNumber(): number } | null) => (d === null ? null : d.toNumber());

// ---------- opções de formulário ----------
export interface Option {
  id: string;
  name: string;
  isActive: boolean;
}

export const queryBrandOptions = (): Promise<Option[]> =>
  run("brand-options", () => getDb().brand.findMany({ select: { id: true, name: true, isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }));

export const queryCategoryOptions = (): Promise<Option[]> =>
  run("category-options", () => getDb().category.findMany({ select: { id: true, name: true, isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }));

// ---------- dashboard ----------
export interface DashboardStats {
  productsActive: number;
  productsInactive: number;
  brands: number;
  brandsInactive: number;
  categories: number;
  categoriesInactive: number;
  variants: number;
  variantsInactive: number;
  /** Produtos ATIVOS por situação de estoque (calculada sobre as variantes ativas). */
  productsOutOfStock: number;
  productsLowStock: number;
  productsUnknownStock: number;
  productsWithoutActiveVariant: number;
  lowStockThreshold: number;
}

export const queryDashboardStats = (): Promise<DashboardStats> =>
  run("dashboard", async () => {
    const db = getDb();
    const [productsActive, productsInactive, brands, brandsInactive, categories, categoriesInactive, variants, variantsInactive, activeProducts] =
      await Promise.all([
        db.product.count({ where: { isActive: true } }),
        db.product.count({ where: { isActive: false } }),
        db.brand.count(),
        db.brand.count({ where: { isActive: false } }),
        db.category.count(),
        db.category.count({ where: { isActive: false } }),
        db.productVariant.count(),
        db.productVariant.count({ where: { isActive: false } }),
        db.product.findMany({ where: { isActive: true }, select: { variants: { where: { isActive: true }, select: { stock: true } } } }),
      ]);
    const tally: Record<ProductStockStatus, number> = { none: 0, out: 0, low: 0, unknown: 0, ok: 0 };
    for (const p of activeProducts) tally[productStockStatus(p.variants.map((v) => v.stock))]++;
    return {
      productsActive,
      productsInactive,
      brands,
      brandsInactive,
      categories,
      categoriesInactive,
      variants,
      variantsInactive,
      productsOutOfStock: tally.out,
      productsLowStock: tally.low,
      productsUnknownStock: tally.unknown,
      productsWithoutActiveVariant: tally.none,
      lowStockThreshold: LOW_STOCK_THRESHOLD,
    };
  });

// ---------- produtos ----------
export type ProductStatusFilter = "all" | "active" | "inactive";
export type ProductSort = "name" | "recent" | "order";

export interface ProductFilters {
  q?: string;
  brandId?: string;
  categoryId?: string;
  status?: ProductStatusFilter;
  sort?: ProductSort;
  page?: number;
}

export interface AdminProductRow {
  id: string;
  slug: string;
  name: string;
  image: string | null;
  brandName: string;
  brandActive: boolean;
  categoryName: string;
  categoryActive: boolean;
  isActive: boolean;
  isDemo: boolean;
  variantTotal: number;
  variantActive: number;
  /** Preço de vitrine (variante padrão; senão a primeira ativa). */
  price: number | null;
  salePrice: number | null;
  stock: ProductStockStatus;
  /** Soma do estoque das variantes ativas, só quando TODAS têm estoque informado. */
  stockTotal: number | null;
  updatedAt: Date;
}

export const queryAdminProducts = (filters: ProductFilters): Promise<Page<AdminProductRow>> =>
  run("products", async () => {
    const q = filters.q?.trim();
    const where: Prisma.ProductWhereInput = {
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : {}),
      ...(filters.brandId ? { brandId: filters.brandId } : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.status === "active" ? { isActive: true } : filters.status === "inactive" ? { isActive: false } : {}),
    };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      filters.sort === "recent" ? [{ updatedAt: "desc" }, { id: "asc" }] : filters.sort === "order" ? [{ sortOrder: "asc" }, { id: "asc" }] : [{ name: "asc" }, { id: "asc" }];
    const page = Math.max(1, filters.page ?? 1);
    const db = getDb();
    const [total, rows] = await Promise.all([
      db.product.count({ where }),
      db.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * PRODUCTS_PAGE_SIZE,
        take: PRODUCTS_PAGE_SIZE,
        select: {
          id: true,
          slug: true,
          name: true,
          images: true,
          isActive: true,
          isDemo: true,
          updatedAt: true,
          brand: { select: { name: true, isActive: true } },
          category: { select: { name: true, isActive: true } },
          variants: { orderBy: { sortOrder: "asc" }, select: { price: true, salePrice: true, stock: true, isActive: true, isDefault: true } },
        },
      }),
    ]);
    const items = rows.map((r): AdminProductRow => {
      const active = r.variants.filter((v) => v.isActive);
      const base = active.find((v) => v.isDefault) ?? active[0] ?? null;
      return {
        id: r.id,
        slug: r.slug,
        name: r.name,
        image: r.images[0] ?? null,
        brandName: r.brand.name,
        brandActive: r.brand.isActive,
        categoryName: r.category.name,
        categoryActive: r.category.isActive,
        isActive: r.isActive,
        isDemo: r.isDemo,
        variantTotal: r.variants.length,
        variantActive: active.length,
        price: base ? base.price.toNumber() : null,
        salePrice: base ? toNumber(base.salePrice) : null,
        stock: productStockStatus(active.map((v) => v.stock)),
        stockTotal: active.length && active.every((v) => v.stock !== null) ? active.reduce((sum, v) => sum + (v.stock ?? 0), 0) : null,
        updatedAt: r.updatedAt,
      };
    });
    return paginate(items, total, page, PRODUCTS_PAGE_SIZE);
  });

export interface AdminVariant {
  id: string;
  sku: string;
  size: string | null;
  flavor: string | null;
  price: number;
  salePrice: number | null;
  stock: number | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface AdminProductDetail {
  id: string;
  slug: string;
  name: string;
  description: string;
  brandId: string;
  categoryId: string;
  images: string[];
  goals: string[];
  tags: string[];
  weight: string | null;
  nutrition: unknown;
  ingredients: string | null;
  usage: string | null;
  bestSeller: boolean;
  isActive: boolean;
  isDemo: boolean;
  sortOrder: number;
  brandActive: boolean;
  categoryActive: boolean;
  variants: AdminVariant[];
}

export const queryAdminProduct = (id: string): Promise<AdminProductDetail | null> =>
  run("product", async () => {
    const r = await getDb().product.findUnique({
      where: { id },
      include: {
        brand: { select: { isActive: true } },
        category: { select: { isActive: true } },
        variants: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      },
    });
    if (!r) return null;
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      brandId: r.brandId,
      categoryId: r.categoryId,
      images: r.images,
      goals: r.goals,
      tags: r.tags,
      weight: r.weight,
      nutrition: r.nutrition,
      ingredients: r.ingredients,
      usage: r.usage,
      bestSeller: r.bestSeller,
      isActive: r.isActive,
      isDemo: r.isDemo,
      sortOrder: r.sortOrder,
      brandActive: r.brand.isActive,
      categoryActive: r.category.isActive,
      variants: r.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        size: v.size,
        flavor: v.flavor,
        price: v.price.toNumber(),
        salePrice: toNumber(v.salePrice),
        stock: v.stock,
        isDefault: v.isDefault,
        isActive: v.isActive,
        sortOrder: v.sortOrder,
      })),
    };
  });

// ---------- marcas e categorias ----------
export interface AdminBrand {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo: string | null;
  isActive: boolean;
  sortOrder: number;
  productCount: number;
}

export const queryAdminBrands = (): Promise<AdminBrand[]> =>
  run("brands", async () =>
    (await getDb().brand.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true } } } })).map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      description: b.description,
      logo: b.logo,
      isActive: b.isActive,
      sortOrder: b.sortOrder,
      productCount: b._count.products,
    })),
  );

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
  productCount: number;
}

export const queryAdminCategories = (): Promise<AdminCategory[]> =>
  run("categories", async () =>
    (await getDb().category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true } } } })).map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      icon: c.icon,
      isActive: c.isActive,
      sortOrder: c.sortOrder,
      productCount: c._count.products,
    })),
  );

// ---------- estoque ----------
export type InventoryFilter = "all" | "in" | "out" | "low" | "unknown";

export interface InventoryRow {
  variantId: string;
  productId: string;
  productName: string;
  productActive: boolean;
  sku: string;
  size: string | null;
  flavor: string | null;
  stock: number | null;
  status: StockStatus;
  isActive: boolean;
}

export const queryInventory = (filters: { q?: string; filter?: InventoryFilter; page?: number }): Promise<Page<InventoryRow>> =>
  run("inventory", async () => {
    const q = filters.q?.trim();
    const stockWhere: Prisma.ProductVariantWhereInput =
      filters.filter === "in" ? { stock: { gt: 0 } }
      : filters.filter === "out" ? { stock: 0 }
      : filters.filter === "low" ? { stock: { gte: 1, lte: LOW_STOCK_THRESHOLD } }
      : filters.filter === "unknown" ? { stock: null }
      : {};
    const where: Prisma.ProductVariantWhereInput = {
      ...stockWhere,
      ...(q
        ? {
            OR: [
              { sku: { contains: q, mode: "insensitive" } },
              { flavor: { contains: q, mode: "insensitive" } },
              { size: { contains: q, mode: "insensitive" } },
              { product: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    const page = Math.max(1, filters.page ?? 1);
    const db = getDb();
    const [total, rows] = await Promise.all([
      db.productVariant.count({ where }),
      db.productVariant.findMany({
        where,
        orderBy: [{ product: { name: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
        skip: (page - 1) * INVENTORY_PAGE_SIZE,
        take: INVENTORY_PAGE_SIZE,
        select: {
          id: true,
          sku: true,
          size: true,
          flavor: true,
          stock: true,
          isActive: true,
          product: { select: { id: true, name: true, isActive: true } },
        },
      }),
    ]);
    const items = rows.map((v): InventoryRow => ({
      variantId: v.id,
      productId: v.product.id,
      productName: v.product.name,
      productActive: v.product.isActive,
      sku: v.sku,
      size: v.size,
      flavor: v.flavor,
      stock: v.stock,
      status: stockStatus(v.stock),
      isActive: v.isActive,
    }));
    return paginate(items, total, page, INVENTORY_PAGE_SIZE);
  });
