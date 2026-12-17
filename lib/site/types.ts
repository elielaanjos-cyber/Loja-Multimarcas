/** Banner como a loja o recebe (já filtrado: só ativos, em ordem). */
export interface SiteBanner {
  id: string;
  eyebrow: string | null;
  title: string | null;
  subtitle: string | null;
  ctaLabel: string | null;
  ctaHref: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  style: string;
}
