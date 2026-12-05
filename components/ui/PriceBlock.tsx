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
            <span className="ml-2 rounded bg-sale px-1.5 py-0.5 text-[11px] font-bold text-white">
              -{pricing.discountPercent}%
            </span>
          )}
        </p>
      )}
      <p className={`${large ? "text-3xl" : "text-lg"} font-bold text-ink`}>
        <span className="sr-only">{pricing.hasSale ? "Preço promocional: " : "Preço: "}</span>
        {formatBRL(pricing.current)}
      </p>
    </div>
  );
}
