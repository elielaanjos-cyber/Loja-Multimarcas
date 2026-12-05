"use client";
import { useActionState, useState } from "react";
import { createProductAction, updateProductAction } from "@/lib/admin/actions";
import { formatNutritionRows } from "@/lib/admin/schemas";
import { validateImageRef } from "@/lib/admin/images";
import type { AdminProductDetail, Option } from "@/lib/admin/queries";
import type { FormState } from "@/lib/auth/action-state";
import { err, FormMessage } from "@/components/auth/FormParts";
import { AdminCheck, AdminField, AdminSelect, AdminSubmit, AdminTextArea } from "@/components/admin/fields";
import { Card } from "@/components/admin/ui";

const initial: FormState = {};
const nutritionOf = (n: unknown) => n as { servingSize?: string; servingsPerContainer?: string } | null;

/** Cadastro (`mode="create"`, com a primeira variante) e edição de produto. Só envia dados: toda regra roda no servidor. */
export function ProductForm({
  mode,
  brands,
  categories,
  goals,
  product,
}: {
  mode: "create" | "edit";
  brands: Option[];
  categories: Option[];
  goals: { slug: string; name: string }[];
  product?: AdminProductDetail;
}) {
  const [state, action] = useActionState(mode === "create" ? createProductAction : updateProductAction, initial);
  const v = (key: string, fallback = "") => state.values?.[key] ?? fallback;
  const on = (key: string, fallback: boolean) => (state.values ? state.values[key] === "on" : fallback);
  const selectedGoals = state.values ? (state.values.goals ?? "").split(",").filter(Boolean) : (product?.goals ?? []);
  const nutrition = nutritionOf(product?.nutrition ?? null);
  const [images, setImages] = useState(state.values?.images ?? product?.images.join("\n") ?? "");
  const previews = images.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && validateImageRef(l) === null).slice(0, 10);
  const option = (o: Option) => ({ value: o.id, label: o.isActive ? o.name : `${o.name} (inativa)` });

  return (
    <form action={action} className="space-y-5" noValidate>
      {product && <input type="hidden" name="id" value={product.id} />}
      <FormMessage state={state} />

      <Card title="Informações principais">
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Nome do produto" name="name" defaultValue={v("name", product?.name)} error={err(state, "name")} maxLength={150} className="sm:col-span-2" />
          <AdminField
            label="Slug (endereço)" name="slug" defaultValue={v("slug", product?.slug)} error={err(state, "slug")} required={false} maxLength={100}
            hint="Letras minúsculas, números e hífens. Vazio = gerado a partir do nome. Alterar muda o endereço da página do produto."
          />
          <AdminField label="Peso / conteúdo" name="weight" defaultValue={v("weight", product?.weight ?? "")} error={err(state, "weight")} required={false} maxLength={40} hint="Ex.: 900 g" />
          <AdminTextArea label="Descrição" name="description" defaultValue={v("description", product?.description)} error={err(state, "description")} rows={5} maxLength={5000} className="sm:col-span-2" />
          <AdminSelect label="Marca" name="brandId" defaultValue={v("brandId", product?.brandId)} error={err(state, "brandId")} placeholder="Selecione…" options={brands.map(option)} />
          <AdminSelect label="Categoria" name="categoryId" defaultValue={v("categoryId", product?.categoryId)} error={err(state, "categoryId")} placeholder="Selecione…" options={categories.map(option)} />
        </div>
      </Card>

      {mode === "create" && (
        <Card title="Primeira variante" description="Todo produto precisa de ao menos uma variante. Depois de salvar, você adiciona os demais tamanhos e sabores.">
          <div className="grid gap-4 sm:grid-cols-3">
            <AdminField label="SKU" name="v_sku" defaultValue={v("v_sku")} error={err(state, "v_sku")} maxLength={64} hint="Código único. Ex.: WHEY-CHOC-900" />
            <AdminField label="Tamanho" name="v_size" defaultValue={v("v_size")} error={err(state, "v_size")} required={false} maxLength={60} hint="Ex.: 900 g" />
            <AdminField label="Sabor" name="v_flavor" defaultValue={v("v_flavor")} error={err(state, "v_flavor")} required={false} maxLength={60} />
            <AdminField label="Preço (R$)" name="v_price" defaultValue={v("v_price")} error={err(state, "v_price")} inputMode="decimal" placeholder="129,90" />
            <AdminField label="Preço promocional (R$)" name="v_salePrice" defaultValue={v("v_salePrice")} error={err(state, "v_salePrice")} required={false} inputMode="decimal" hint="Deve ser menor que o preço." />
            <AdminField label="Estoque" name="v_stock" defaultValue={v("v_stock")} error={err(state, "v_stock")} required={false} inputMode="numeric" hint="Vazio = não informado (não é zero)." />
          </div>
        </Card>
      )}

      <Card title="Imagens" description="Uma por linha; a primeira é a imagem principal. Use URL http(s) ou um caminho de public/ (ex.: /produtos/whey.jpg). Não há upload nesta etapa.">
        <AdminTextArea
          label="Endereços das imagens" name="images" value={images} onChange={setImages} error={err(state, "images")} required={false} rows={4}
          placeholder={"https://exemplo.com/foto-1.jpg\n/produtos/foto-2.jpg"}
          hint="URLs de outros sites precisam estar liberadas no navegador do cliente; prefira arquivos em public/."
        />
        {previews.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Pré-visualização das imagens">
            {previews.map((src, i) => (
              <li key={`${src}-${i}`} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- pré-visualização de URL arbitrária (o domínio não está em images.remotePatterns) */}
                <img src={src} alt={`Pré-visualização ${i + 1}`} referrerPolicy="no-referrer" className="h-20 w-20 rounded border border-line bg-surface-muted object-contain" />
                {i === 0 && <span className="absolute bottom-0 left-0 right-0 bg-black/70 text-center text-[10px] font-semibold text-white">Principal</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Classificação">
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Objetivos <span className="font-normal text-ink-muted">(opcional)</span></legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {goals.map((g) => (
              <label key={g.slug} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="goals" value={g.slug} defaultChecked={selectedGoals.includes(g.slug)} className="h-4 w-4 rounded border-line accent-black" />
                {g.name}
              </label>
            ))}
          </div>
          {err(state, "goals") && <p role="alert" className="mt-1 text-sm text-sale">{err(state, "goals")}</p>}
        </fieldset>
        <AdminField label="Tags" name="tags" defaultValue={v("tags", product?.tags.join(", "))} error={err(state, "tags")} required={false} hint="Separadas por vírgula." className="mt-4" />
      </Card>

      <details className="rounded-lg border border-line bg-surface p-4 sm:p-5" open={Boolean(product?.ingredients || product?.usage || product?.nutrition)}>
        <summary className="cursor-pointer text-base font-bold">Informações complementares <span className="text-sm font-normal text-ink-muted">(opcionais)</span></summary>
        <p className="mt-1 text-sm text-ink-muted">Preencha apenas com dados reais do rótulo do fabricante. Campos vazios não aparecem na loja.</p>
        <div className="mt-4 grid gap-4">
          <AdminTextArea label="Ingredientes" name="ingredients" defaultValue={v("ingredients", product?.ingredients ?? "")} error={err(state, "ingredients")} required={false} rows={3} maxLength={5000} />
          <AdminTextArea label="Modo de uso" name="usage" defaultValue={v("usage", product?.usage ?? "")} error={err(state, "usage")} required={false} rows={3} maxLength={5000} />
          <div className="grid gap-4 sm:grid-cols-2">
            <AdminField label="Porção" name="nutritionServing" defaultValue={v("nutritionServing", nutrition?.servingSize ?? "")} error={err(state, "nutritionServing")} required={false} maxLength={80} hint="Ex.: 30 g" />
            <AdminField label="Porções por embalagem" name="nutritionPerContainer" defaultValue={v("nutritionPerContainer", nutrition?.servingsPerContainer ?? "")} error={err(state, "nutritionPerContainer")} required={false} maxLength={80} />
          </div>
          <AdminTextArea
            label="Informação nutricional (um nutriente por linha)" name="nutritionRows" defaultValue={v("nutritionRows", formatNutritionRows(product?.nutrition))}
            error={err(state, "nutritionRows")} required={false} rows={5} placeholder={"Nome | Quantidade | %VD (opcional)"} hint="Formato: Nome | Quantidade | %VD. Deixe tudo vazio para não exibir a tabela."
          />
        </div>
      </details>

      <Card title="Configurações">
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminCheck label="Produto ativo (visível na loja)" name="isActive" defaultChecked={on("isActive", product?.isActive ?? true)} error={err(state, "isActive")} hint="Desativar tira da loja sem apagar. Exige ao menos uma variante ativa." />
          <AdminCheck label="Produto demonstrativo" name="isDemo" defaultChecked={on("isDemo", product?.isDemo ?? false)} hint="Marque só para itens fictícios de vitrine. Produtos novos são reais por padrão." />
          <AdminCheck label="Destacar como mais vendido" name="bestSeller" defaultChecked={on("bestSeller", product?.bestSeller ?? false)} hint="Use somente se a informação for verdadeira." />
          <AdminField label="Ordem de exibição" name="sortOrder" defaultValue={v("sortOrder", mode === "edit" ? String(product?.sortOrder ?? "") : "")} error={err(state, "sortOrder")} required={false} inputMode="numeric" hint={mode === "create" ? "Vazio = vai para o fim do catálogo." : "Menor número aparece antes."} />
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <AdminSubmit className="px-6">{mode === "create" ? "Cadastrar produto" : "Salvar alterações"}</AdminSubmit>
      </div>
    </form>
  );
}
