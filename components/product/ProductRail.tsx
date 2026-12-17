import { ProductCard } from "@/components/product/ProductCard";
import type { Product } from "@/types/product";

/** Vitrine: rolagem lateral (snap) no mobile e grade a partir de `sm`. */
export function ProductRail({ products }: { products: Product[] }) {
  return (
    <ul className="-mx-4 flex scroll-px-4 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 xl:grid-cols-5">
      {products.map((p, i) => (
        <li key={p.id} className="w-[62%] shrink-0 snap-start sm:w-auto">
          <ProductCard product={p} index={i} />
        </li>
      ))}
    </ul>
  );
}
