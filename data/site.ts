export const siteConfig = {
  /** Identidade provisória — substituir quando a marca definitiva existir. */
  name: "MINHA LOJA",
  tagline: "Suplementos e nutrição esportiva das melhores marcas",
  description:
    "Loja multimarcas de suplementos alimentares, produtos esportivos e nutrição. Compare produtos de diferentes fabricantes em um só lugar.",
  /**
   * Endereço público do site (links dos e-mails, sitemap, canonical). Defina NEXT_PUBLIC_SITE_URL em produção
   * (ex.: https://www.minhaloja.com.br). Na Vercel, sem ela, usa o domínio de produção do projeto.
   */
  url:
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  announcement: "Catálogo de demonstração: produtos e preços fictícios para validação do layout.",
  /** Avisos da faixa rolante do topo (um por item). Vazio = a faixa não aparece. Use só informações reais. */
  announcements: [
    "Catálogo de demonstração: produtos e preços fictícios para validação do layout.",
  ] as string[],
  /**
   * Barra de campanha com contagem regressiva, abaixo do cabeçalho. `null` = não aparece.
   * Ex.: { title: "Semana da creatina", subtitle: "Descontos em toda a categoria.", href: "/categories/creatina", endsAt: "2026-12-31T23:59:59-03:00" }
   * Some sozinha quando `endsAt` passa.
   */
  campaign: null as { title: string; subtitle?: string; href?: string; endsAt: string } | null,
  legal: {
    companyName: "Razão social a definir",
    cnpj: "CNPJ a definir",
    address: "Endereço a definir",
  },
  /**
   * Informações comerciais. Só aparecem na loja quando preenchidas com dados REAIS.
   * Deixe `null`/vazio enquanto a política não existir (a interface não exibe nada).
   */
  freeShippingThreshold: null as number | null, // ex.: 250 => barra "falta R$ X para frete grátis" no mini-carrinho
  contact: { phone: null as string | null, email: null as string | null, hours: null as string | null },
  paymentMethods: [] as string[], // ex.: ["Visa", "Mastercard", "Pix"]
  /** Faixa de benefícios da home. Hoje: capacidades reais da loja. Troque por políticas comerciais reais. */
  benefits: [
    { icon: "layers", title: "Catálogo multimarcas", text: "Vários fabricantes em um só lugar." },
    { icon: "filter", title: "Filtros completos", text: "Marca, objetivo, sabor, tamanho e preço." },
    { icon: "heart", title: "Favoritos", text: "Salve produtos para comprar depois." },
    { icon: "cart", title: "Carrinho salvo", text: "Seus itens ficam guardados no navegador." },
  ],
  social: [
    { label: "Instagram", href: undefined as string | undefined },
    { label: "Facebook", href: undefined as string | undefined },
    { label: "YouTube", href: undefined as string | undefined },
  ],
};

export interface InfoPage {
  slug: string;
  title: string;
}

export const footerGroups: { title: string; links: InfoPage[] }[] = [
  {
    title: "Institucional",
    links: [
      { slug: "sobre-nos", title: "Sobre nós" },
      { slug: "nossas-marcas", title: "Nossas marcas" },
    ],
  },
  {
    title: "Atendimento",
    links: [
      { slug: "central-de-atendimento", title: "Central de atendimento" },
      { slug: "perguntas-frequentes", title: "Perguntas frequentes" },
    ],
  },
  {
    title: "Políticas de compra",
    links: [
      { slug: "politica-de-compra", title: "Política de compra" },
      { slug: "politica-de-privacidade", title: "Política de privacidade" },
      { slug: "termos-de-uso", title: "Termos de uso" },
    ],
  },
  {
    title: "Trocas e devoluções",
    links: [{ slug: "trocas-e-devolucoes", title: "Trocas e devoluções" }],
  },
];

export const infoPages: InfoPage[] = footerGroups.flatMap((g) => g.links);
