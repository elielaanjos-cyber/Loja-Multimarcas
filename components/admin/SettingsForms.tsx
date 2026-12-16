"use client";
import { useActionState, useState } from "react";
import { saveSettingsAction } from "@/lib/admin/content-actions";
import type { FormState } from "@/lib/auth/action-state";
import { BENEFIT_ICONS, DEFAULT_COLORS, EDITABLE_PAGES, SOCIAL_LABELS, type SiteSettings } from "@/lib/site/settings-schema";
import { err, FormMessage } from "@/components/auth/FormParts";
import { AdminField, AdminSelect, AdminSubmit, AdminTextArea } from "@/components/admin/fields";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { Card } from "@/components/admin/ui";

/**
 * Formulários das configurações do site. Cada cartão salva só a sua parte (campo oculto `section`),
 * então um erro num cartão não perde o que foi digitado nos outros.
 */
const initial: FormState = {};

function useSection() {
  const [state, action] = useActionState(saveSettingsAction, initial);
  const v = (k: string, fb: string | null | undefined = "") => state.values?.[k] ?? fb ?? "";
  return { state, action, v, e: (k: string) => err(state, k) };
}

function Footer({ state }: { state: FormState }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
      {state.message && <span className={`text-sm ${state.ok ? "text-emerald-700" : "text-sale"}`} aria-hidden="true">{state.ok ? "✓ Salvo" : ""}</span>}
      <AdminSubmit className="px-6">Salvar</AdminSubmit>
    </div>
  );
}

const COLOR_FIELDS: { key: keyof SiteSettings["colors"]; label: string; hint: string }[] = [
  { key: "brand", label: "Cor principal", hint: "Cabeçalho, menu, links e destaques." },
  { key: "buy", label: "Botões de compra", hint: "\"Comprar\" e \"Adicionar ao carrinho\"." },
  { key: "price", label: "Preço", hint: "Cor do preço de venda." },
  { key: "sale", label: "Promoções", hint: "Etiquetas de desconto e \"Ofertas\"." },
];

function ColorField({ name, label, hint, value, onChange }: { name: string; label: string; hint: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={`c-${name}`} className="mb-1 block text-sm font-semibold">{label}</label>
      <div className="flex items-center gap-2">
        <input id={`c-${name}`} type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-line bg-surface p-1" />
        <input name={name} value={value} onChange={(e) => onChange(e.target.value)} maxLength={7} aria-label={`${label} (código)`} className="w-28 rounded-md border border-line bg-surface px-3 py-2 font-mono text-sm" />
      </div>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
    </div>
  );
}

export function IdentityForm({ settings }: { settings: SiteSettings }) {
  const { state, action, v, e } = useSection();
  const [colors, setColors] = useState<Record<string, string>>(() =>
    Object.fromEntries(COLOR_FIELDS.map((c) => [c.key, v(`colors.${c.key}`, settings.colors[c.key])])),
  );
  return (
    <Card title="Identidade da loja" description="Nome, logotipo e cores que aparecem em todo o site.">
      <form action={action} noValidate>
        <input type="hidden" name="section" value="identidade" />
        <FormMessage state={state} />
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <AdminField label="Nome da loja" name="name" defaultValue={v("name", settings.name)} error={e("name")} maxLength={60} />
          <AdminField label="Frase curta (aparece na aba do navegador e no Google)" name="tagline" defaultValue={v("tagline", settings.tagline)} error={e("tagline")} required={false} maxLength={120} />
          <AdminTextArea label="Descrição da loja (rodapé e Google)" name="description" defaultValue={v("description", settings.description)} error={e("description")} required={false} rows={2} maxLength={400} className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <ImageUploader
              name="logoUrl" label="Logotipo (opcional)" defaultValue={[v("logoUrl", settings.logoUrl)]} error={e("logoUrl")} maxSize={800} previewClass="h-14 w-48 object-contain bg-brand"
              hint="Prefira PNG com fundo transparente e letras claras (o cabeçalho é colorido). Sem logotipo, o nome aparece escrito."
            />
          </div>
        </div>
        <h4 className="mt-6 text-sm font-bold">Cores</h4>
        <div className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COLOR_FIELDS.map((c) => (
            <ColorField key={c.key} name={`colors.${c.key}`} label={c.label} hint={c.hint} value={colors[c.key]} onChange={(val) => setColors((prev) => ({ ...prev, [c.key]: val }))} />
          ))}
        </div>
        <button type="button" className="mt-2 text-sm font-semibold text-brand underline" onClick={() => setColors({ ...DEFAULT_COLORS })}>
          Voltar às cores originais
        </button>
        {(e("colors.brand") || e("colors.buy") || e("colors.sale") || e("colors.price")) && <p role="alert" className="mt-1 text-sm text-sale">Use cores no formato #RRGGBB.</p>}
        <Footer state={state} />
      </form>
    </Card>
  );
}

export function TopBarsForm({ settings }: { settings: SiteSettings }) {
  const { state, action, v, e } = useSection();
  const campaign = settings.campaign;
  const [enabled, setEnabled] = useState(state.values ? state.values.campaignEnabled === "on" : Boolean(campaign));
  const endsLocal = campaign ? toLocalInput(campaign.endsAt) : "";
  return (
    <Card title="Faixas do topo do site" description="Avisos que aparecem acima do cabeçalho, em todas as páginas.">
      <form action={action} noValidate className="space-y-4">
        <input type="hidden" name="section" value="topo" />
        <FormMessage state={state} />
        <AdminTextArea
          label="Avisos da faixa rolante (um por linha)" name="announcements" defaultValue={v("announcements", settings.announcements.join("\n"))} error={e("announcements")} required={false} rows={3}
          placeholder={"Frete grátis acima de R$ 299\nParcele em até 10x sem juros"} hint="Deixe vazio para esconder a faixa."
        />
        <AdminField
          label="Frete grátis a partir de (R$)" name="freeShippingThreshold" defaultValue={v("freeShippingThreshold", settings.freeShippingThreshold === null ? "" : String(settings.freeShippingThreshold).replace(".", ","))}
          error={e("freeShippingThreshold")} required={false} inputMode="decimal" placeholder="299,90" hint="Mostra uma faixa “falta R$ X para frete grátis” e a barra no carrinho. Vazio = não mostra."
        />
        <div className="rounded-lg border border-line p-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="campaignEnabled" checked={enabled} onChange={(ev) => setEnabled(ev.target.checked)} className="h-4 w-4 accent-black" />
            Mostrar campanha com contagem regressiva
          </label>
          {enabled && (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <AdminField label="Título da campanha" name="campaignTitle" defaultValue={v("campaignTitle", campaign?.title)} error={e("campaign.title")} maxLength={80} placeholder="Ex.: Black Friday" />
              <AdminField label="Termina em (horário de Brasília)" name="campaignEndsAt" type="datetime-local" defaultValue={v("campaignEndsAt", endsLocal)} error={e("campaign.endsAt")} />
              <AdminField label="Subtítulo" name="campaignSubtitle" defaultValue={v("campaignSubtitle", campaign?.subtitle)} error={e("campaign.subtitle")} required={false} maxLength={160} />
              <AdminField label="Link da campanha" name="campaignHref" defaultValue={v("campaignHref", campaign?.href)} error={e("campaign.href")} required={false} maxLength={300} placeholder="/products?sale=1" />
              <p className="text-xs text-ink-muted sm:col-span-2">A faixa some sozinha quando o prazo termina.</p>
            </div>
          )}
        </div>
        <Footer state={state} />
      </form>
    </Card>
  );
}

/** "2026-12-31T23:59:00-03:00" -> "2026-12-31T23:59" (no horário de Brasília). */
function toLocalInput(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t - 3 * 3600_000).toISOString().slice(0, 16);
}

export function ContactForm({ settings }: { settings: SiteSettings }) {
  const { state, action, v, e } = useSection();
  const c = settings.contact;
  return (
    <Card title="Contato, redes sociais e rodapé" description="Campos vazios não aparecem no site.">
      <form action={action} noValidate>
        <input type="hidden" name="section" value="contato" />
        <FormMessage state={state} />
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <AdminField label="Telefone" name="contact.phone" defaultValue={v("contact.phone", c.phone)} error={e("contact.phone")} required={false} maxLength={40} placeholder="(11) 4002-8922" />
          <AdminField label="WhatsApp" name="contact.whatsapp" defaultValue={v("contact.whatsapp", c.whatsapp)} error={e("contact.whatsapp")} required={false} maxLength={40} placeholder="(11) 99999-9999" hint="Vira um botão de WhatsApp no rodapé." />
          <AdminField label="E-mail" name="contact.email" type="email" defaultValue={v("contact.email", c.email)} error={e("contact.email")} required={false} maxLength={120} />
          <AdminField label="Horário de atendimento" name="contact.hours" defaultValue={v("contact.hours", c.hours)} error={e("contact.hours")} required={false} maxLength={120} placeholder="Seg. a sex., 9h às 18h" />
        </div>
        <h4 className="mt-6 text-sm font-bold">Redes sociais</h4>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          {(Object.keys(SOCIAL_LABELS) as (keyof SiteSettings["social"])[]).map((k) => (
            <AdminField key={k} label={SOCIAL_LABELS[k]} name={`social.${k}`} defaultValue={v(`social.${k}`, settings.social[k])} error={e(`social.${k}`)} required={false} maxLength={300} placeholder={`https://${k}.com/sualoja`} />
          ))}
        </div>
        <h4 className="mt-6 text-sm font-bold">Pagamento e dados da empresa</h4>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <AdminTextArea label="Formas de pagamento (uma por linha)" name="paymentMethods" defaultValue={v("paymentMethods", settings.paymentMethods.join("\n"))} error={e("paymentMethods")} required={false} rows={4} placeholder={"Pix\nVisa\nMastercard\nBoleto"} className="sm:col-span-2" />
          <AdminField label="Razão social" name="legal.companyName" defaultValue={v("legal.companyName", settings.legal.companyName)} error={e("legal.companyName")} required={false} maxLength={120} />
          <AdminField label="CNPJ" name="legal.cnpj" defaultValue={v("legal.cnpj", settings.legal.cnpj)} error={e("legal.cnpj")} required={false} maxLength={40} />
          <AdminField label="Endereço" name="legal.address" defaultValue={v("legal.address", settings.legal.address)} error={e("legal.address")} required={false} maxLength={200} className="sm:col-span-2" />
        </div>
        <Footer state={state} />
      </form>
    </Card>
  );
}

const iconOptions = Object.entries(BENEFIT_ICONS).map(([value, label]) => ({ value, label }));

export function HomeTextsForm({ settings }: { settings: SiteSettings }) {
  const { state, action, v, e } = useSection();
  return (
    <Card title="Textos da página inicial" description="Faixa de vantagens (abaixo do banner) e a seção “Sobre” no fim da home.">
      <form action={action} noValidate>
        <input type="hidden" name="section" value="home" />
        <FormMessage state={state} />
        <h4 className="mt-3 text-sm font-bold">Vantagens (até 4; título vazio = não aparece)</h4>
        <div className="mt-2 space-y-3">
          {[0, 1, 2, 3].map((i) => {
            const b = settings.benefits[i];
            return (
              <div key={i} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-[14rem_1fr_1.5fr]">
                <AdminSelect label={`Ícone ${i + 1}`} name={`benefit${i}.icon`} defaultValue={v(`benefit${i}.icon`, b?.icon ?? "shield")} options={iconOptions} />
                <AdminField label="Título" name={`benefit${i}.title`} defaultValue={v(`benefit${i}.title`, b?.title)} required={false} maxLength={60} placeholder="Frete grátis" />
                <AdminField label="Texto" name={`benefit${i}.text`} defaultValue={v(`benefit${i}.text`, b?.text)} required={false} maxLength={120} placeholder="Acima de R$ 299" />
              </div>
            );
          })}
        </div>
        {e("benefits") && <p role="alert" className="mt-1 text-sm text-sale">{e("benefits")}</p>}

        <h4 className="mt-6 text-sm font-bold">Seção “Sobre”</h4>
        <div className="mt-2 grid gap-4">
          <AdminField label="Título" name="aboutTitle" defaultValue={v("aboutTitle", settings.about.title)} required={false} maxLength={80} hint={`Vazio = “Sobre a ${settings.name}”.`} />
          <AdminTextArea label="Texto (deixe uma linha em branco entre parágrafos)" name="aboutText" defaultValue={v("aboutText", settings.about.text)} error={e("about.text")} required={false} rows={6} maxLength={2000} hint="Texto vazio = a seção não aparece." />
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 rounded-lg border border-line p-3">
                <AdminField label={`Destaque ${i + 1}`} name={`highlight${i}.title`} defaultValue={v(`highlight${i}.title`, settings.about.highlights[i]?.title)} required={false} maxLength={60} />
                <AdminField label="Texto" name={`highlight${i}.text`} defaultValue={v(`highlight${i}.text`, settings.about.highlights[i]?.text)} required={false} maxLength={140} />
              </div>
            ))}
          </div>
        </div>
        <Footer state={state} />
      </form>
    </Card>
  );
}

export function PagesForm({ settings }: { settings: SiteSettings }) {
  const { state, action, v, e } = useSection();
  return (
    <form action={action} noValidate className="space-y-4">
      <input type="hidden" name="section" value="paginas" />
      <FormMessage state={state} />
      {EDITABLE_PAGES.map((p) => (
        <Card key={p.slug} title={p.title} description={`Endereço: /info/${p.slug}`}>
          <AdminTextArea
            label="Texto da página" name={`page.${p.slug}`} defaultValue={v(`page.${p.slug}`, settings.pages[p.slug])} error={e(`pages.${p.slug}`)} required={false} rows={8} maxLength={20000}
            hint="Deixe uma linha em branco entre parágrafos. Linhas começando com “# ” viram subtítulos; com “- ”, itens de lista. Vazio = mostra “conteúdo em breve”."
          />
        </Card>
      ))}
      <div className="sticky bottom-0 flex justify-end border-t border-line bg-surface-muted/95 py-3"><AdminSubmit className="px-6">Salvar todas as páginas</AdminSubmit></div>
    </form>
  );
}

