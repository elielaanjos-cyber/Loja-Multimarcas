"use client";
import { useState } from "react";
import Link from "next/link";
import { Minus, Plus } from "lucide-react";
import { getPricing } from "@/lib/pricing";
import { formatBRL } from "@/lib/format";
import { PriceBlock } from "@/components/ui/PriceBlock";
import { OptionGroup } from "@/components/product/OptionGroup";
import { AddToCartButton } from "@/components/product/AddToCartButton";
import { FavoriteButton } from "@/components/product/FavoriteButton";
import type { Product } from "@/types/product";

export function ProductPurchase({ product }: { product: Product }) {
  const [flavor, setFlavor] = useState(product.flavors[0] ?? "");
  const [size, setSize] = useState(product.sizes[0]?.label ?? "");
  const [quantity, setQuantity] = useState(1);

  const pricing = getPricing(product, size || undefined);
  const maxQty = Math.min(product.stock ?? 99, 99);
  const unavailable = product.stock === 0;
  const installments = product.installments;

  return (
    <div className="space-y-5">
      <div>
        <PriceBlock pricing={pricing} large />
        {installments && (
          <p className="mt-1 text-sm text-ink-muted">
            ou {installments.count}x de {formatBRL(pricing.current / installments.count)}
            {installments.interestFree ? " sem juros" : ""}
          </p>
        )}
      </div>

      {product.sizes.length > 0 && (
        <OptionGroup legend="Tamanho" name="size" options={product.sizes.map((s) => s.label)} value={size} onChange={setSize} />
      )}
      {product.flavors.length > 0 && (
        <OptionGroup legend="Sabor" name="flavor" options={product.flavors} value={flavor} onChange={setFlavor} />
      )}

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <p id="qty-label" className="mb-2 text-sm font-semibold">Quantidade</p>
          <div role="group" aria-labelledby="qty-label" className="flex items-center rounded-md border border-line">
            <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity <= 1} className="p-2.5 disabled:opacity-40" aria-label="Diminuir quantidade">
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="w-10 text-center text-sm font-semibold" aria-live="polite">{quantity}</span>
            <button type="button" onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))} disabled={quantity >= maxQty} className="p-2.5 disabled:opacity-40" aria-label="Aumentar quantidade">
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="flex flex-1 items-center gap-2">
          <AddToCartButton product={product} flavor={flavor || undefined} size={size || undefined} quantity={quantity} className="min-w-48 flex-1 rounded-lg py-3.5 text-base font-extrabold uppercase tracking-wide" />
          <FavoriteButton productId={product.id} productName={product.name} className="border border-line" />
        </div>
      </div>

      {product.stock !== null && (
        <p className={`text-sm font-medium ${unavailable ? "text-sale" : "text-price"}`}>
          {unavailable ? "Produto indisponível no momento" : `Em estoque (${product.stock} un.)`}
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-surface p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] lg:hidden">
        <div className="min-w-0">
          {pricing.hasSale && <p className="text-xs text-ink-muted line-through">{formatBRL(pricing.original)}</p>}
          <p className="text-lg font-extrabold leading-tight text-price">{formatBRL(pricing.current)}</p>
        </div>
        <AddToCartButton product={product} flavor={flavor || undefined} size={size || undefined} quantity={quantity} className="flex-1 py-3 uppercase tracking-wide" />
      </div>

      <p className="text-sm text-ink-muted">
        O cálculo de frete ainda não está disponível nesta versão. <Link href="/cart" className="underline hover:text-accent">Ver carrinho</Link>
      </p>
    </div>
  );
}
