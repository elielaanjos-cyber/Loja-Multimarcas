import type { MetadataRoute } from "next";
import { siteConfig } from "@/data/site";
import { getBrands, getCategories, getProducts } from "@/lib/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, brands] = await Promise.all([getProducts(), getCategories(), getBrands()]);
  const url = (path: string) => `${siteConfig.url}${path}`;
  return [
    { url: url("/") },
    { url: url("/products") },
    ...categories.map((c) => ({ url: url(`/categories/${c.slug}`) })),
    ...brands.map((b) => ({ url: url(`/brands/${b.slug}`) })),
    ...products.map((p) => ({ url: url(`/products/${p.slug}`) })),
  ];
}
