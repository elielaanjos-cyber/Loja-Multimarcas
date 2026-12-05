import type { Product } from "@/types/product";

export interface Pricing {
  original: number;
  current: number;
  hasSale: boolean;
  discountPercent: number;
}

export function getPricing(
  product: Pick<Product, "price" | "salePrice" | "sizes">,
  sizeLabel?: string,
): Pricing {
  const size = sizeLabel ? product.sizes.find((s) => s.label === sizeLabel) : undefined;
  const original = size ? size.price : product.price;
  const sale = size ? size.salePrice : product.salePrice;
  const hasSale = sale !== undefined && sale < original;
  return {
    original,
    current: hasSale ? sale : original,
    hasSale,
    discountPercent: hasSale ? Math.round((1 - sale / original) * 100) : 0,
  };
}
