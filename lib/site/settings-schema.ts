import { z } from "zod";
import { siteConfig, infoPages } from "@/data/site";

/**
 * Configurações gerais do site editáveis pelo painel (/admin/aparencia e /admin/paginas).
 * Ficam no banco (tabela `site_settings`, chave "site") como JSON e são validadas aqui. Sem nada gravado,
 * valem os padrões abaixo (os mesmos que antes ficavam fixos em data/site.ts): o site continua igual até o dono editar.
 * Este arquivo NÃO importa nada de servidor: é usado pelas Server Actions, pela loja e pelos formulários.
 */

/** Chave da linha de configurações na tabela site_settings. */
export const SETTINGS_KEY = "site";

const HEX = /^#[0-9a-fA-F]{6}$/;
const text = (max: number) => z.string().trim().max(max, `Texto muito longo (máximo ${max} caracteres).`);
const optional = (max: number) => text(max).nullable();

export const BENEFIT_ICONS = {
  truck: "Caminhão (entrega/frete)",
  percent: "Porcentagem (desconto)",
  shield: "Escudo (compra segura)",
  cart: "Carrinho",
  heart: "Coração",
  layers: "Camadas (variedade)",
  filter: "Filtros",
  card: "Cartão (parcelamento)",
  pix: "Pix / dinheiro",
  chat: "Atendimento",
  gift: "Presente",
  star: "Estrela (qualidade)",
} as const;
export type BenefitIcon = keyof typeof BENEFIT_ICONS;
const benefitIcon = z.enum(Object.keys(BENEFIT_ICONS) as [BenefitIcon, ...BenefitIcon[]]);

export const DEFAULT_COLORS = { brand: "#0a5fae", buy: "#1e9e45", sale: "#e5482a", price: "#15803d" } as const;

export const settingsSchema = z.object({
  name: text(60).min(1, "Informe o nome da loja."),
  tagline: text(120),
  description: text(400),
  /** Logotipo (imagem). Vazio = o nome aparece escrito. */
  logoUrl: optional(500),
  colors: z.object({
    brand: z.string().regex(HEX, "Cor inválida."),
    buy: z.string().regex(HEX, "Cor inválida."),
    sale: z.string().regex(HEX, "Cor inválida."),
    price: z.string().regex(HEX, "Cor inválida."),
  }),
  announcements: z.array(text(160)).max(10, "No máximo 10 avisos."),
  campaign: z
    .object({ title: text(80).min(1), subtitle: text(160), href: text(300), endsAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Data inválida.") })
    .nullable(),
  freeShippingThreshold: z.number().positive().max(100000).nullable(),
  contact: z.object({ phone: optional(40), whatsapp: optional(40), email: optional(120), hours: optional(120) }),
  social: z.object({ instagram: optional(300), facebook: optional(300), youtube: optional(300), tiktok: optional(300) }),
  paymentMethods: z.array(text(40)).max(20),
  legal: z.object({ companyName: text(120), cnpj: text(40), address: text(200) }),
  benefits: z.array(z.object({ icon: benefitIcon, title: text(60).min(1), text: text(120) })).max(4),
  about: z.object({ title: text(80), text: text(2000), highlights: z.array(z.object({ title: text(60).min(1), text: text(140) })).max(3) }),
  /** Texto das páginas institucionais (rodapé), por slug. Vazio = mensagem padrão "em breve". */
  pages: z.record(z.string(), text(20000)),
});

export type SiteSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: SiteSettings = {
  name: siteConfig.name,
  tagline: siteConfig.tagline,
  description: siteConfig.description,
  logoUrl: null,
  colors: { ...DEFAULT_COLORS },
  announcements: [...siteConfig.announcements],
  campaign: siteConfig.campaign ? { subtitle: "", href: "", ...siteConfig.campaign } : null,
  freeShippingThreshold: siteConfig.freeShippingThreshold,
  contact: { phone: siteConfig.contact.phone, whatsapp: null, email: siteConfig.contact.email, hours: siteConfig.contact.hours },
  social: { instagram: null, facebook: null, youtube: null, tiktok: null },
  paymentMethods: [...siteConfig.paymentMethods],
  legal: { ...siteConfig.legal },
  benefits: siteConfig.benefits.map((b) => ({ icon: b.icon as BenefitIcon, title: b.title, text: b.text })),
  about: {
    title: "",
    text:
      "Somos uma loja multimarcas: reunimos suplementos, produtos esportivos e itens de nutrição de fabricantes consolidados em um único catálogo, para você comparar e escolher com praticidade.\n\nNão fabricamos produtos próprios. Cada item exibido pertence ao seu fabricante, e as informações técnicas seguem os dados oficiais de cada marca.",
    highlights: [
      { title: "Catálogo multimarcas", text: "Diferentes fabricantes lado a lado." },
      { title: "Busca e filtros", text: "Por marca, categoria, objetivo e preço." },
      { title: "Compra simples", text: "Carrinho salvo no seu navegador." },
    ],
  },
  pages: {},
};

/**
 * Lê o JSON gravado campo a campo: um campo inválido (ex.: gravado por uma versão antiga) volta ao padrão
 * sem derrubar os demais. Nunca lança.
 */
export function readSettings(stored: unknown): SiteSettings {
  const source = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(settingsSchema.shape)) {
    const fallback = DEFAULT_SETTINGS[key as keyof SiteSettings];
    if (!(key in source)) { out[key] = fallback; continue; }
    const parsed = (schema as z.ZodType).safeParse(source[key]);
    out[key] = parsed.success ? parsed.data : fallback;
  }
  return out as SiteSettings;
}

/** Slugs das páginas institucionais editáveis (lista fixa do rodapé). */
export const EDITABLE_PAGES = infoPages;

/** Links das redes sociais, na ordem do rodapé. */
export const SOCIAL_LABELS: Record<keyof SiteSettings["social"], string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  tiktok: "TikTok",
};

/** Mistura uma cor hex com preto (`amount` 0–1): tons mais escuros para hover/faixas. */
export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}

/** Mistura com branco: fundo claro de realces. */
export function lighten(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) + (255 - ((n >> shift) & 255)) * amount);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}

/** CSS das cores escolhidas no painel. Só emite o que difere do padrão (o padrão continua em app/globals.css). */
export function themeCss(colors: SiteSettings["colors"]): string {
  const vars: string[] = [];
  if (colors.brand.toLowerCase() !== DEFAULT_COLORS.brand) {
    vars.push(`--brand:${colors.brand}`, `--brand-strong:${darken(colors.brand, 0.25)}`, `--accent:${colors.brand}`, `--accent-soft:${lighten(colors.brand, 0.9)}`);
  }
  if (colors.buy.toLowerCase() !== DEFAULT_COLORS.buy) vars.push(`--buy:${colors.buy}`, `--buy-strong:${darken(colors.buy, 0.2)}`);
  if (colors.sale.toLowerCase() !== DEFAULT_COLORS.sale) vars.push(`--sale:${colors.sale}`);
  if (colors.price.toLowerCase() !== DEFAULT_COLORS.price) vars.push(`--price:${colors.price}`);
  return vars.length ? `:root{${vars.join(";")}}` : "";
}

/** Link do WhatsApp a partir do número digitado (só dígitos; assume Brasil se faltar o 55). */
export function whatsappLink(phone: string | null): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (!digits.startsWith("55")) digits = `55${digits}`;
  return `https://wa.me/${digits}`;
}
