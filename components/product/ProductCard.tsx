import Link from "next/link";
import { formatBRL } from "@/lib/format";
import { getPricing } from "@/lib/pricing";
import { ProductImage } from "@/components/ui/ProductImage";
import { Rating } from "@/components/ui/Rating";
import { PriceBlock } from "@/components/ui/PriceBlock";
import { ButtonLink } from "@/components/ui/Button";
import { AddToCartButton } from "@/components/product/AddToCartButton";
import { FavoriteButton } from "@/components/product/FavoriteButton";
import type { Product } from "@/types/product";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const pricing = getPricing(product);
  const hasOptions = product.flavors.length > 1 || product.sizes.length > 1;
  const href = `/products/${product.slug}`;
  const hints = [
    product.sizes.length > 1 ? `${product.sizes.length} tamanhos` : null,
    product.flavors.length > 1 ? `${product.flavors.length} sabores` : null,
  ].filter(Boolean);
  const unavailable = product.stock === 0;
  const installments = product.installments;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm transition-shadow hover:shadow-lg">
      <div className="absolute left-2 top-2 z-10 flex flex-col items-start gap-1">
        {pricing.hasSale && (
          <span className="rounded-full bg-sale px-2.5 py-0.5 text-xs font-extrabold text-white">-{pricing.discountPercent}%</span>
        )}
        {product.bestSeller && (
          <span className="rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand-foreground">Mais vendido</span>
        )}
      </div>
      <FavoriteButton productId={product.id} productName={product.name} className="absolute right-2 top-2 z-10" />
      <Link href={href} tabIndex={-1} aria-hidden="true" className="block overflow-hidden">
        <ProductImage alt={product.name} src={product.images[0]} icon={product.category.icon} seed={index} />
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{product.brand.name}</p>
        <h3 className="min-h-10 text-sm font-semibold leading-5">
          <Link href={href} className="line-clamp-2 hover:text-brand">
            {product.name}
            {product.weight && <span className="font-normal text-ink-muted"> · {product.weight.replace(/ /g, "\u00A0")}</span>}
          </Link>
        </h3>
        {product.rating && <Rating rating={product.rating} />}
        {hints.length > 0 && <p className="text-xs text-ink-muted">{hints.join(" · ")}</p>}
        <div className="mt-auto pt-2">
          <PriceBlock pricing={pricing} showBadge={false} />
          {installments && (
            <p className="text-xs text-ink-muted">
              ou {installments.count}x de {formatBRL(pricing.current / installments.count)}
              {installments.interestFree ? " sem juros" : ""}
            </p>
          )}
        </div>
        <div className="mt-2 flex">
          {unavailable ? (
            <span className="w-full rounded-lg bg-surface-muted py-2.5 text-center text-sm font-semibold text-ink-muted">Indisponível</span>
          ) : hasOptions ? (
            <ButtonLink href={href} variant="buy" className="w-full rounded-lg font-extrabold uppercase tracking-wide">
              Escolher opções
            </ButtonLink>
          ) : (
            <AddToCartButton product={product} flavor={product.flavors[0]} size={product.sizes[0]?.label} label="Comprar" className="w-full rounded-lg font-extrabold uppercase tracking-wide" />
          )}
        </div>
      </div>
    </article>
  );
}
