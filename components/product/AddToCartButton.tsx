"use client";
import { useState } from "react";
import { Check, ShoppingCart } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { buttonClasses } from "@/components/ui/Button";
import { getPricing } from "@/lib/pricing";
import type { Product } from "@/types/product";

export function toCartItem(product: Product, opts: { flavor?: string; size?: string; quantity?: number } = {}) {
  const pricing = getPricing(product, opts.size);
  return {
    productId: product.id,
    slug: product.slug,
    name: product.name,
    brandName: product.brand.name,
    categorySlug: product.categorySlug,
    flavor: opts.flavor,
    size: opts.size,
    unitPrice: pricing.current,
    originalPrice: pricing.original,
    quantity: opts.quantity,
    maxQuantity: product.stock ?? undefined,
  };
}

export function AddToCartButton({
  product,
  flavor,
  size,
  quantity = 1,
  label = "Adicionar ao carrinho",
  className = "",
}: {
  product: Product;
  flavor?: string;
  size?: string;
  quantity?: number;
  /** Texto do botão (o cartão usa "Comprar"). */
  label?: string;
  className?: string;
}) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const unavailable = product.stock === 0;

  function handleClick() {
    addItem(toCartItem(product, { flavor, size, quantity }));
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2000);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={unavailable}
        className={buttonClasses("buy", className)}
      >
        {added ? <Check className="h-4 w-4" aria-hidden="true" /> : <ShoppingCart className="h-4 w-4" aria-hidden="true" />}
        {unavailable ? "Indisponível" : added ? "Adicionado" : label}
      </button>
      <span role="status" className="sr-only">
        {added ? `${product.name} adicionado ao carrinho` : ""}
      </span>
    </>
  );
}
