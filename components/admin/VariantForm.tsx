"use client";
import { useActionState } from "react";
import { createVariantAction, updateVariantAction } from "@/lib/admin/actions";
import type { AdminVariant } from "@/lib/admin/queries";
import type { FormState } from "@/lib/auth/action-state";
import { err, FormMessage } from "@/components/auth/FormParts";
import { AdminCheck, AdminField, AdminSubmit } from "@/components/admin/fields";
import { moneyInput } from "@/components/admin/ui";

const initial: FormState = {};

/** Variante nova (`variant` ausente) ou existente. Preço é único por tamanho: o servidor alinha as demais do mesmo tamanho. */
export function VariantForm({ productId, variant }: { productId: string; variant?: AdminVariant }) {
  const [state, action] = useActionState(variant ? updateVariantAction : createVariantAction, initial);
  const v = (key: string, fallback = "") => state.values?.[key] ?? fallback;
  const on = (key: string, fallback: boolean) => (state.values ? state.values[key] === "on" : fallback);
  // `key` renova os campos quando o servidor devolve dados novos (ex.: preço alinhado ao tamanho).
  const formKey = variant ? `${variant.id}-${variant.price}-${variant.salePrice}-${variant.stock}-${variant.isDefault}-${variant.isActive}` : "new";

  return (
    <form action={action} key={formKey} className="space-y-4" noValidate>
      {variant ? <input type="hidden" name="variantId" value={variant.id} /> : <input type="hidden" name="productId" value={productId} />}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <AdminField label="SKU" name="sku" defaultValue={v("sku", variant?.sku)} error={err(state, "sku")} maxLength={64} />
        <AdminField label="Tamanho" name="size" defaultValue={v("size", variant?.size ?? "")} error={err(state, "size")} required={false} maxLength={60} hint="Ex.: 900 g" />
        <AdminField label="Sabor" name="flavor" defaultValue={v("flavor", variant?.flavor ?? "")} error={err(state, "flavor")} required={false} maxLength={60} />
        <AdminField label="Preço (R$)" name="price" defaultValue={v("price", moneyInput(variant?.price))} error={err(state, "price")} inputMode="decimal" hint="Único por tamanho: vale para todos os sabores do mesmo tamanho." />
        <AdminField label="Preço promocional (R$)" name="salePrice" defaultValue={v("salePrice", moneyInput(variant?.salePrice))} error={err(state, "salePrice")} required={false} inputMode="decimal" hint="Menor que o preço." />
        <AdminField label="Estoque" name="stock" defaultValue={v("stock", variant?.stock === null || variant === undefined ? "" : String(variant.stock))} error={err(state, "stock")} required={false} inputMode="numeric" hint="Vazio = não informado." />
      </div>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <AdminCheck label="Variante padrão" name="isDefault" defaultChecked={on("isDefault", variant?.isDefault ?? false)} error={err(state, "isDefault")} hint="Define o preço de vitrine. Só uma por produto." />
        <AdminCheck label="Ativa (visível na loja)" name="isActive" defaultChecked={on("isActive", variant?.isActive ?? true)} error={err(state, "isActive")} />
        <AdminSubmit className="ml-auto">{variant ? "Salvar variante" : "Adicionar variante"}</AdminSubmit>
      </div>
    </form>
  );
}
