"use client";
import { useActionState } from "react";
import { updateStockAction } from "@/lib/admin/actions";
import type { FormState } from "@/lib/auth/action-state";
import { AdminSubmit } from "@/components/admin/fields";

/** Edição rápida do estoque de uma variante. Vazio = "não informado". */
export function StockForm({ variantId, stock, label }: { variantId: string; stock: number | null; label: string }) {
  const [state, action] = useActionState(updateStockAction, {} as FormState);
  const value = state.values?.stock ?? (stock === null ? "" : String(stock));
  const invalid = !state.ok && Boolean(state.message);
  return (
    <form action={action} key={`${variantId}-${stock}`} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="variantId" value={variantId} />
      <label htmlFor={`stock-${variantId}`} className="sr-only">Estoque de {label}</label>
      <input
        id={`stock-${variantId}`} name="stock" defaultValue={value} inputMode="numeric" placeholder="n/i" aria-invalid={invalid || undefined}
        className={`w-24 rounded-md border bg-surface px-2 py-1.5 text-sm tabular-nums ${invalid ? "border-sale" : "border-line"}`}
      />
      <AdminSubmit variant="outline" className="px-3 py-1.5">Salvar</AdminSubmit>
      {state.message && <span role={state.ok ? "status" : "alert"} className={`text-xs ${state.ok ? "text-ink-muted" : "text-sale"}`}>{state.message}</span>}
    </form>
  );
}
