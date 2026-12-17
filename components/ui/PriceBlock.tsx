import { formatBRL } from "@/lib/format";
import type { Pricing } from "@/lib/pricing";

export function PriceBlock({ pricing, large = false, showBadge = true }: { pricing: Pricing; large?: boolean; showBadge?: boolean }) {
  return (
    <div>
      {pricing.hasSale && (
        <p className="text-xs text-ink-muted">
          <span className="sr-only">Preço original: </span>
          <s>{formatBRL(pricing.original)}</s>
          {showBadge && (
            <span className="ml-2 rounded-full bg-sale px-2 py-0.5 text-[11px] font-bold text-white">
              -{pricing.discountPercent}%
            </span>
          )}
        </p>
      )}
      <p className={`${large ? "text-3xl" : "text-xl"} font-extrabold text-price`}>
        <span className="sr-only">{pricing.hasSale ? "Preço promocional: " : "Preço: "}</span>
        {formatBRL(pricing.current)}
      </p>
    </div>
  );
}
