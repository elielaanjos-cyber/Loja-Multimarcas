export interface CartLine {
  key: string;
  productId: string;
  slug: string;
  name: string;
  brandName: string;
  categorySlug: string;
  flavor?: string;
  size?: string;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  maxQuantity?: number;
}
