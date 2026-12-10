export interface Banner {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta: { label: string; href: string };
  /** Fundos ilustrativos; trocar por imagens das campanhas reais. */
  gradient: string;
}

export const banners: Banner[] = [
  {
    id: "proteinas",
    eyebrow: "Multimarcas",
    title: "Proteínas das principais marcas",
    subtitle: "Compare opções de diferentes fabricantes em um só lugar.",
    cta: { label: "Ver proteínas", href: "/categories/proteinas" },
    gradient: "from-sky-600 via-blue-700 to-indigo-900",
  },
  {
    id: "ofertas",
    eyebrow: "Ofertas",
    title: "Produtos em promoção",
    subtitle: "Veja os itens com preço promocional no catálogo.",
    cta: { label: "Ver ofertas", href: "/products?sale=1" },
    gradient: "from-orange-500 via-red-600 to-rose-800",
  },
  {
    id: "marcas",
    eyebrow: "Marcas",
    title: "Compre pela sua marca preferida",
    subtitle: "Growth, Max Titanium, Integralmedica, DUX, Dark Lab, Probiótica e outras.",
    cta: { label: "Explorar catálogo", href: "/products" },
    gradient: "from-emerald-600 via-teal-700 to-sky-900",
  },
];

/** Banners secundários (abaixo do carrossel). Hoje gradientes; trocar por imagens das campanhas reais. */
export const secondaryBanners: Banner[] = [
  {
    id: "promo-ofertas",
    eyebrow: "Ofertas",
    title: "Produtos em promoção",
    subtitle: "Veja os itens com preço promocional.",
    cta: { label: "Ver ofertas", href: "/products?sale=1" },
    gradient: "from-orange-500 to-red-700",
  },
  {
    id: "promo-mais-vendidos",
    eyebrow: "Destaques",
    title: "Mais vendidos",
    subtitle: "Os produtos que mais saem da loja.",
    cta: { label: "Ver mais vendidos", href: "/products?best=1" },
    gradient: "from-blue-700 to-indigo-950",
  },
];
