"use client";
import Link from "next/link";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useHydrated } from "@/hooks/useHydrated";
import { formatBRL } from "@/lib/format";
import { ButtonLink, buttonClasses } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import type { Category } from "@/types/product";

export function CartView({ categories }: { categories: Category[] }) {
  const hydrated = useHydrated();
  const { lines, count, subtotal, setQuantity, removeItem, clear } = useCart();
  const iconOf = (slug: string) => categories.find((c) => c.slug === slug)?.icon ?? "package";

  if (!hydrated) {
    return <div className="h-64 animate-pulse rounded-lg bg-surface-muted" aria-busy="true"><span className="sr-only">Carregando carrinho…</span></div>;
  }

  if (lines.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line p-12 text-center">
        <ShoppingCart className="mx-auto h-10 w-10 text-ink-muted" aria-hidden="true" />
        <p className="mt-3 text-lg font-bold">Seu carrinho está vazio</p>
        <p className="mt-1 text-sm text-ink-muted">Adicione produtos para vê-los aqui.</p>
        <ButtonLink href="/products" className="mt-5">Explorar produtos</ButtonLink>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <section aria-label="Itens do carrinho">
        <ul className="divide-y divide-line rounded-lg border border-line">
          {lines.map((line) => (
            <li key={line.key} className="flex gap-4 p-4">
              <div className="w-20 shrink-0 overflow-hidden rounded-md border border-line sm:w-24">
                <ProductImage alt={line.name} icon={iconOf(line.categorySlug)} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-xs uppercase tracking-wide text-ink-muted">{line.brandName}</p>
                <Link href={`/products/${line.slug}`} className="font-semibold hover:text-accent hover:underline">{line.name}</Link>
                {(line.size || line.flavor) && (
                  <p className="text-sm text-ink-muted">{[line.size, line.flavor].filter(Boolean).join(" · ")}</p>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex items-center rounded-md border border-line" role="group" aria-label={`Quantidade de ${line.name}`}>
                    <button type="button" onClick={() => setQuantity(line.key, line.quantity - 1)} disabled={line.quantity <= 1} className="p-2 disabled:opacity-40" aria-label="Diminuir quantidade">
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="w-9 text-center text-sm font-semibold" aria-live="polite">{line.quantity}</span>
                    <button type="button" onClick={() => setQuantity(line.key, line.quantity + 1)} disabled={line.quantity >= (line.maxQuantity ?? 99)} className="p-2 disabled:opacity-40" aria-label="Aumentar quantidade">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="font-bold">
                    <span className="sr-only">Total do item: </span>
                    {formatBRL(line.unitPrice * line.quantity)}
                  </p>
                  <button type="button" onClick={() => removeItem(line.key)} className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-sale">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remover<span className="sr-only"> {line.name} do carrinho</span>
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={clear} className="mt-3 text-sm text-ink-muted underline hover:text-sale">Esvaziar carrinho</button>
      </section>

      <aside aria-label="Resumo do pedido" className="h-fit rounded-lg border border-line bg-surface-muted p-5 lg:sticky lg:top-40">
        <h2 className="text-lg font-bold">Resumo do pedido</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between"><dt>Itens</dt><dd>{count}</dd></div>
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-semibold">{formatBRL(subtotal)}</dd></div>
          <div className="flex justify-between text-ink-muted"><dt>Frete</dt><dd>Em breve</dd></div>
        </dl>
        <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
          <span className="font-bold">Total parcial</span>
          <span className="text-2xl font-extrabold">{formatBRL(subtotal)}</span>
        </div>
        <button type="button" disabled aria-describedby="checkout-aviso" className={buttonClasses("primary", "mt-5 w-full py-3")}>
          Finalizar compra
        </button>
        <p id="checkout-aviso" className="mt-2 text-xs text-ink-muted">
          Checkout e pagamento ainda não estão disponíveis nesta versão.
        </p>
        <Link href="/products" className="mt-4 block text-center text-sm font-semibold text-accent underline">Continuar comprando</Link>
      </aside>
    </div>
  );
}
