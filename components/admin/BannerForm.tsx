"use client";
import { useActionState, useState } from "react";
import { saveBannerAction } from "@/lib/admin/content-actions";
import type { FormState } from "@/lib/auth/action-state";
import { BANNER_STYLES, BANNER_STYLE_KEYS } from "@/lib/site/banner-styles";
import { err, FormMessage } from "@/components/auth/FormParts";
import { AdminCheck, AdminField, AdminSubmit } from "@/components/admin/fields";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { Card } from "@/components/admin/ui";

export interface BannerFormData {
  id: string;
  placement: "HERO" | "PROMO";
  eyebrow: string | null;
  title: string | null;
  subtitle: string | null;
  ctaLabel: string | null;
  ctaHref: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  style: string;
  isActive: boolean;
  sortOrder: number;
}

const initial: FormState = {};

/** Criar (sem `banner`) ou editar banner da home. */
export function BannerForm({ banner, placement = "HERO" }: { banner?: BannerFormData; placement?: "HERO" | "PROMO" }) {
  const [state, action] = useActionState(saveBannerAction, initial);
  const v = (k: string, fb: string | null | undefined = "") => state.values?.[k] ?? fb ?? "";
  const [style, setStyle] = useState(v("style", banner?.style ?? "azul"));
  const [where, setWhere] = useState(v("placement", banner?.placement ?? placement));
  const hero = where === "HERO";

  return (
    <form action={action} className="space-y-5" noValidate>
      {banner && <input type="hidden" name="id" value={banner.id} />}
      <FormMessage state={state} />

      <Card title="Onde aparece">
        <div className="grid gap-3 sm:grid-cols-2">
          {([["HERO", "Banner principal (carrossel grande do topo da home)", "Tamanho ideal da imagem: 1920 × 600 px"], ["PROMO", "Banner menor (dois lado a lado, abaixo do carrossel)", "Tamanho ideal da imagem: 900 × 400 px"]] as const).map(([value, label, size]) => (
            <label key={value} className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${where === value ? "border-brand bg-accent-soft" : "border-line"}`}>
              <input type="radio" name="placement" value={value} checked={where === value} onChange={() => setWhere(value)} className="mt-1 accent-black" />
              <span><span className="block font-semibold">{label}</span><span className="text-xs text-ink-muted">{size}</span></span>
            </label>
          ))}
        </div>
        {err(state, "placement") && <p role="alert" className="mt-1 text-sm text-sale">{err(state, "placement")}</p>}
      </Card>

      <Card title="Imagem" description="Envie a arte pronta do banner. Se a arte já tiver os textos escritos, deixe os campos de texto abaixo vazios. Sem imagem, o banner usa um fundo colorido com os textos.">
        <div className="grid gap-5 lg:grid-cols-2">
          <ImageUploader name="imageUrl" label="Imagem para computador" defaultValue={[v("imageUrl", banner?.imageUrl)]} error={err(state, "imageUrl")} maxSize={2400} previewClass="h-28 w-56 object-cover" />
          <ImageUploader name="mobileImageUrl" label="Imagem para celular (opcional)" defaultValue={[v("mobileImageUrl", banner?.mobileImageUrl)]} error={err(state, "mobileImageUrl")} maxSize={1200} previewClass="h-28 w-28 object-cover" hint={hero ? "Formato quadrado ou vertical (ex.: 800 × 800 px). Sem ela, o celular usa a imagem de computador." : "Sem ela, o celular usa a imagem de computador."} />
        </div>
      </Card>

      <Card title="Textos e botão" description="Todos opcionais quando há imagem.">
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Chamada pequena (acima do título)" name="eyebrow" defaultValue={v("eyebrow", banner?.eyebrow)} error={err(state, "eyebrow")} required={false} maxLength={40} placeholder="Ex.: Ofertas" />
          <AdminField label="Título" name="title" defaultValue={v("title", banner?.title)} error={err(state, "title")} required={false} maxLength={120} placeholder="Ex.: Semana do Whey" />
          <AdminField label="Subtítulo" name="subtitle" defaultValue={v("subtitle", banner?.subtitle)} error={err(state, "subtitle")} required={false} maxLength={200} className="sm:col-span-2" />
          <AdminField label="Texto do botão" name="ctaLabel" defaultValue={v("ctaLabel", banner?.ctaLabel)} error={err(state, "ctaLabel")} required={false} maxLength={40} placeholder="Ex.: Ver ofertas" />
          <AdminField
            label="Link (para onde o banner leva)" name="ctaHref" defaultValue={v("ctaHref", banner?.ctaHref)} error={err(state, "ctaHref")} required={false} maxLength={300}
            placeholder="/products?sale=1" hint="Copie o endereço de uma página da loja (ex.: /categories/proteinas) ou cole um link completo."
          />
        </div>
      </Card>

      <Card title="Cor de fundo" description="Usada quando o banner não tem imagem.">
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Cor de fundo">
          {BANNER_STYLE_KEYS.map((key) => (
            <label key={key} className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-2 text-xs font-semibold ${style === key ? "border-ink ring-2 ring-ink" : "border-line"}`}>
              <input type="radio" name="style" value={key} checked={style === key} onChange={() => setStyle(key)} className="sr-only" />
              <span className={`h-10 w-20 rounded bg-gradient-to-r ${BANNER_STYLES[key].hero}`} aria-hidden="true" />
              {BANNER_STYLES[key].label}
            </label>
          ))}
        </div>
      </Card>

      <Card title="Exibição">
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminCheck label="Mostrar na loja" name="isActive" defaultChecked={state.values ? state.values.isActive === "on" : (banner?.isActive ?? true)} hint="Desmarque para esconder sem apagar." />
          <AdminField label="Posição" name="sortOrder" defaultValue={v("sortOrder", banner ? String(banner.sortOrder) : "")} error={err(state, "sortOrder")} required={false} inputMode="numeric" hint="1 = primeiro. Vazio = depois dos outros. Também dá para usar as setas na lista." />
        </div>
      </Card>

      <div className="flex justify-end"><AdminSubmit className="px-6">{banner ? "Salvar banner" : "Criar banner"}</AdminSubmit></div>
    </form>
  );
}

