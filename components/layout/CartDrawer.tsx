"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useCartDrawer } from "@/hooks/useCartDrawer";
import { formatBRL } from "@/lib/format";
import { buttonClasses } from "@/components/ui/Button";

/** Mini-carrinho lateral. `freeShippingThreshold` só é exibido quando a loja define uma política real. */
export function CartDrawer({ freeShippingThreshold }: { freeShippingThreshold: number | null }) {
  const { isOpen, closeDrawer } = useCartDrawer();
  const { lines, count, subtotal, setQuantity, removeItem } = useCart();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closeDrawer();
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [isOpen, closeDrawer]);

  if (!isOpen) return null;
  const remaining = freeShippingThreshold !== null ? Math.max(0, freeShippingThreshold - subtotal) : null;
  const progress = freeShippingThreshold ? Math.min(100, (subtotal / freeShippingThreshold) * 100) : 0;

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={closeDrawer} aria-hidden="true" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Meu carrinho" className="relative flex h-full w-full max-w-md flex-col bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-extrabold">Meu carrinho {count > 0 && <span className="text-ink-muted">({count})</span>}</h2>
          <button ref={closeRef} type="button" onClick={closeDrawer} className="rounded-md p-2 hover:bg-surface-muted">
            <X className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Fechar carrinho</span>
          </button>
        </div>

        {remaining !== null && lines.length > 0 && (
          <div className="border-b border-line bg-surface-muted px-5 py-3 text-sm">
            {remaining > 0 ? (
              <p>
                Adicione <strong>{formatBRL(remaining)}</strong> para ter <strong>frete grátis</strong>
              </p>
            ) : (
              <p className="font-semibold text-accent">Você ganhou frete grátis!</p>
            )}
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso para frete grátis">
              <div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <ShoppingCart className="h-10 w-10 text-ink-muted" aria-hidden="true" />
            <p className="font-bold">Seu carrinho está vazio</p>
            <p className="text-sm text-ink-muted">Explore os produtos e adicione itens para começar.</p>
            <Link href="/products" onClick={closeDrawer} className={buttonClasses("primary")}>
              Começar a comprar
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {lines.map((line) => (
                <li key={line.key} className="py-4">
                  <Link href={`/products/${line.slug}`} onClick={closeDrawer} className="text-sm font-semibold hover:text-accent hover:underline">
                    {line.name}
                  </Link>
                  <p className="text-xs text-ink-muted">{[line.brandName, line.size, line.flavor].filter(Boolean).join(" · ")}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center rounded-md border border-line" role="group" aria-label={`Quantidade de ${line.name}`}>
                      <button type="button" onClick={() => setQuantity(line.key, line.quantity - 1)} disabled={line.quantity <= 1} className="p-1.5 disabled:opacity-40" aria-label="Diminuir quantidade">
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">{line.quantity}</span>
                      <button type="button" onClick={() => setQuantity(line.key, line.quantity + 1)} disabled={line.quantity >= (line.maxQuantity ?? 99)} className="p-1.5 disabled:opacity-40" aria-label="Aumentar quantidade">
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-sm font-bold">{formatBRL(line.unitPrice * line.quantity)}</p>
                    <button type="button" onClick={() => removeItem(line.key)} className="p-1.5 text-ink-muted hover:text-sale">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span className="sr-only">Remover {line.name}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="border-t border-line p-5">
              <div className="mb-3 flex items-baseline justify-between">
                <span className="font-semibold">Subtotal</span>
                <span className="text-xl font-extrabold">{formatBRL(subtotal)}</span>
              </div>
              <Link href="/cart" onClick={closeDrawer} className={buttonClasses("primary", "w-full py-3")}>
                Ver carrinho
              </Link>
              <p className="mt-2 text-center text-xs text-ink-muted">Checkout e frete ainda não estão disponíveis nesta versão.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
