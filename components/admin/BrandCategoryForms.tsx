"use client";
import { useActionState } from "react";
import { createBrandAction, createCategoryAction, updateBrandAction, updateCategoryAction } from "@/lib/admin/actions";
import type { AdminBrand, AdminCategory } from "@/lib/admin/queries";
import type { FormState } from "@/lib/auth/action-state";
import { err, FormMessage } from "@/components/auth/FormParts";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { AdminCheck, AdminField, AdminSelect, AdminSubmit, AdminTextArea } from "@/components/admin/fields";

const initial: FormState = {};
const slugHint = "Letras minúsculas, números e hífens. Vazio = gerado a partir do nome.";

/** Marca nova (sem `brand`) ou existente. */
export function BrandForm({ brand }: { brand?: AdminBrand }) {
  const [state, action] = useActionState(brand ? updateBrandAction : createBrandAction, initial);
  const v = (k: string, fb = "") => state.values?.[k] ?? fb;
  const on = state.values ? state.values.isActive === "on" : (brand?.isActive ?? true);
  return (
    <form action={action} key={brand ? `${brand.id}-${brand.slug}-${brand.isActive}` : "new"} className="space-y-4" noValidate>
      {brand && <input type="hidden" name="id" value={brand.id} />}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField label="Nome" name="name" defaultValue={v("name", brand?.name)} error={err(state, "name")} maxLength={80} />
        <AdminField label="Slug" name="slug" defaultValue={v("slug", brand?.slug)} error={err(state, "slug")} required={false} maxLength={100} hint={slugHint} />
        <div className="sm:col-span-2">
          <ImageUploader name="logo" label="Logotipo da marca (opcional)" defaultValue={[v("logo", brand?.logo ?? "")]} error={err(state, "logo")} maxSize={800} previewClass="h-16 w-32 object-contain" />
        </div>
        <AdminTextArea label="Descrição" name="description" defaultValue={v("description", brand?.description ?? "")} error={err(state, "description")} required={false} rows={2} maxLength={500} className="sm:col-span-2" />
        <AdminField label="Ordem de exibição" name="sortOrder" defaultValue={v("sortOrder", brand ? String(brand.sortOrder) : "")} error={err(state, "sortOrder")} required={false} inputMode="numeric" hint={brand ? "Menor número aparece antes." : "Vazio = fim da lista."} />
        <AdminCheck label="Marca ativa" name="isActive" defaultChecked={on} hint="Desativar oculta os produtos desta marca na loja (nada é apagado)." className="self-end" />
      </div>
      <AdminSubmit>{brand ? "Salvar marca" : "Cadastrar marca"}</AdminSubmit>
    </form>
  );
}

/** Categoria nova (sem `category`) ou existente. `icons` = chaves válidas de ícone. */
export function CategoryForm({ category, icons }: { category?: AdminCategory; icons: readonly string[] }) {
  const [state, action] = useActionState(category ? updateCategoryAction : createCategoryAction, initial);
  const v = (k: string, fb = "") => state.values?.[k] ?? fb;
  const on = state.values ? state.values.isActive === "on" : (category?.isActive ?? true);
  return (
    <form action={action} key={category ? `${category.id}-${category.slug}-${category.isActive}` : "new"} className="space-y-4" noValidate>
      {category && <input type="hidden" name="id" value={category.id} />}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField label="Nome" name="name" defaultValue={v("name", category?.name)} error={err(state, "name")} maxLength={80} />
        <AdminField label="Slug" name="slug" defaultValue={v("slug", category?.slug)} error={err(state, "slug")} required={false} maxLength={100} hint={slugHint} />
        <AdminSelect label="Ícone" name="icon" defaultValue={v("icon", category?.icon ?? "package")} error={err(state, "icon")} options={icons.map((i) => ({ value: i, label: i }))} />
        <AdminField label="Ordem de exibição" name="sortOrder" defaultValue={v("sortOrder", category ? String(category.sortOrder) : "")} error={err(state, "sortOrder")} required={false} inputMode="numeric" hint={category ? "Menor número aparece antes." : "Vazio = fim da lista."} />
        <AdminTextArea label="Descrição" name="description" defaultValue={v("description", category?.description ?? "")} error={err(state, "description")} required={false} rows={2} maxLength={500} className="sm:col-span-2" />
        <AdminCheck label="Categoria ativa" name="isActive" defaultChecked={on} hint="Desativar oculta os produtos desta categoria na loja (nada é apagado)." />
      </div>
      <AdminSubmit>{category ? "Salvar categoria" : "Cadastrar categoria"}</AdminSubmit>
    </form>
  );
}
