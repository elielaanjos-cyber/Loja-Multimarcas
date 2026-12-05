import { Star } from "lucide-react";
import type { Product } from "@/types/product";

export function Rating({ rating }: { rating: Product["rating"] }) {
  if (!rating) {
    return <p className="text-xs text-ink-muted">Sem avaliações</p>;
  }
  return (
    <p className="flex items-center gap-1 text-xs text-ink-muted">
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
      <span className="font-semibold text-ink">{rating.average.toFixed(1).replace(".", ",")}</span>
      <span className="sr-only">de 5,</span>
      <span>({rating.count})</span>
    </p>
  );
}
