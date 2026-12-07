"use client";
import Link from "next/link";
import { Heart, MessageCircle, ShoppingCart } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useFavorites } from "@/hooks/useFavorites";
import { useCartDrawer } from "@/hooks/useCartDrawer";

function Badge({ value }: { value: number }) {
  if (value <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute -right-2 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-sale px-1 text-[11px] font-bold text-white"
    >
      {value > 99 ? "99+" : value}
    </span>
  );
}

const item =
  "relative flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-bold text-brand-foreground hover:bg-white/10 sm:px-3";

export function HeaderActions({ account }: { account: React.ReactNode }) {
  const { count: cartCount } = useCart();
  const { count: favCount } = useFavorites();
  const { openDrawer } = useCartDrawer();
  return (
    <nav aria-label="Conta, favoritos e carrinho" className="ml-auto flex items-center">
      {account}
      <Link href="/favorites" className={item} aria-label={`Favoritos (${favCount})`}>
        <span className="relative">
          <Heart className="h-6 w-6" aria-hidden="true" />
          <Badge value={favCount} />
        </span>
        <span className="hidden lg:inline">Favoritos</span>
      </Link>
      <Link href="/info/central-de-atendimento" className={`${item} hidden xl:flex`}>
        <MessageCircle className="h-6 w-6" aria-hidden="true" />
        <span className="leading-tight">
          Fale
          <br />
          conosco
        </span>
      </Link>
      <Link
        href="/cart"
        onClick={(e) => {
          if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            openDrawer();
          }
        }}
        aria-haspopup="dialog"
        className={item}
        aria-label={`Carrinho (${cartCount} ${cartCount === 1 ? "item" : "itens"})`}
      >
        <span className="relative">
          <ShoppingCart className="h-6 w-6" aria-hidden="true" />
          <Badge value={cartCount} />
        </span>
        <span className="hidden lg:inline">Carrinho</span>
      </Link>
    </nav>
  );
}
