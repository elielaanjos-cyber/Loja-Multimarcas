"use client";
import { Heart } from "lucide-react";
import { useFavorites } from "@/hooks/useFavorites";
import { useHydrated } from "@/hooks/useHydrated";
import { ButtonLink } from "@/components/ui/Button";
import { ProductGrid } from "@/components/product/ProductGrid";
import type { Product } from "@/types/product";

export function FavoritesView({ products }: { products: Product[] }) {
  const hydrated = useHydrated();
  const { ids } = useFavorites();
  if (!hydrated) return <div className="h-48 animate-pulse rounded-lg bg-surface-muted" aria-busy="true" />;
  const favorites = products.filter((p) => ids.includes(p.id));
  if (favorites.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line p-12 text-center">
        <Heart className="mx-auto h-10 w-10 text-ink-muted" aria-hidden="true" />
        <p className="mt-3 text-lg font-bold">Você ainda não tem favoritos</p>
        <p className="mt-1 text-sm text-ink-muted">Toque no coração de um produto para salvá-lo aqui.</p>
        <ButtonLink href="/products" className="mt-5">Explorar produtos</ButtonLink>
      </div>
    );
  }
  return <ProductGrid products={favorites} />;
}
