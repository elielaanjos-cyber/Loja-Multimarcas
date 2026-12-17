/**
 * Fundos pré-definidos para banners SEM imagem. As classes ficam escritas por extenso aqui para o Tailwind gerá-las
 * (classes montadas dinamicamente não seriam encontradas). O painel guarda só a chave (ex.: "azul").
 */
export const BANNER_STYLES = {
  azul: { label: "Azul", hero: "from-sky-600 via-blue-700 to-indigo-900", promo: "from-sky-600 to-indigo-900" },
  laranja: { label: "Laranja", hero: "from-orange-500 via-red-600 to-rose-800", promo: "from-orange-500 to-red-700" },
  verde: { label: "Verde", hero: "from-emerald-600 via-teal-700 to-sky-900", promo: "from-emerald-600 to-teal-800" },
  vermelho: { label: "Vermelho", hero: "from-red-600 via-red-700 to-red-900", promo: "from-orange-500 to-red-700" },
  marinho: { label: "Azul-marinho", hero: "from-blue-800 via-indigo-900 to-slate-950", promo: "from-blue-700 to-indigo-950" },
  roxo: { label: "Roxo", hero: "from-fuchsia-600 via-purple-700 to-indigo-900", promo: "from-fuchsia-600 to-purple-900" },
  preto: { label: "Preto", hero: "from-zinc-800 via-zinc-900 to-black", promo: "from-zinc-800 to-zinc-950" },
  dourado: { label: "Dourado", hero: "from-amber-400 via-amber-600 to-orange-800", promo: "from-amber-400 to-orange-700" },
} as const;

export type BannerStyleKey = keyof typeof BANNER_STYLES;
export const BANNER_STYLE_KEYS = Object.keys(BANNER_STYLES) as BannerStyleKey[];

export const bannerGradient = (key: string, kind: "hero" | "promo") =>
  (BANNER_STYLES[key as BannerStyleKey] ?? BANNER_STYLES.azul)[kind];
