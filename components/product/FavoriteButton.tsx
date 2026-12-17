"use client";
import { Heart } from "lucide-react";
import { useFavorites } from "@/hooks/useFavorites";

export function FavoriteButton({ productId, productName, className = "" }: { productId: string; productName: string; className?: string }) {
  const { isFavorite, toggle } = useFavorites();
  const active = isFavorite(productId);
  return (
    <button
      type="button"
      onClick={() => toggle(productId)}
      aria-pressed={active}
      aria-label={active ? `Remover ${productName} dos favoritos` : `Adicionar ${productName} aos favoritos`}
      className={`rounded-full bg-white/90 p-2 shadow-sm hover:bg-white ${className}`}
    >
      <Heart className={`h-5 w-5 ${active ? "fill-sale text-sale" : "text-brand"}`} aria-hidden="true" />
    </button>
  );
}
