import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/Container";
import type { SiteBanner } from "@/lib/site/types";
import { bannerGradient } from "@/lib/site/banner-styles";

function PromoInner({ b }: { b: SiteBanner }) {
  const hasText = Boolean(b.title || b.eyebrow || b.subtitle || b.ctaLabel);
  return (
    <>
      {b.imageUrl && (
        <picture>
          {b.mobileImageUrl && <source media="(max-width: 639px)" srcSet={b.mobileImageUrl} />}
          <img src={b.imageUrl} referrerPolicy="no-referrer" alt={hasText ? "" : (b.title ?? "Campanha")} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        </picture>
      )}
      {hasText && (
        <>
          <span className="relative">
            {b.eyebrow && <span className="block text-xs font-bold uppercase tracking-widest text-white/80">{b.eyebrow}</span>}
            {b.title && <span className="mt-1 block text-2xl font-black uppercase italic leading-tight">{b.title}</span>}
            {b.subtitle && <span className="mt-1 block text-sm text-zinc-200">{b.subtitle}</span>}
          </span>
          {b.ctaHref && (
            <span className="relative flex shrink-0 items-center gap-1 text-sm font-bold uppercase tracking-wide">
              {b.ctaLabel && <span className="hidden sm:inline">{b.ctaLabel}</span>}
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </span>
          )}
        </>
      )}
    </>
  );
}

export function PromoBanners({ banners }: { banners: SiteBanner[] }) {
  if (banners.length === 0) return null;
  return (
    <Container className="mt-8">
      <ul className="grid gap-4 sm:grid-cols-2">
        {banners.map((b) => {
          const cls = `group relative flex min-h-40 items-center justify-between gap-4 overflow-hidden rounded-xl p-6 text-white ${b.imageUrl ? "bg-zinc-900" : `bg-gradient-to-br ${bannerGradient(b.style, "promo")}`} ${b.imageUrl && (b.title || b.eyebrow) ? "before:absolute before:inset-0 before:bg-gradient-to-r before:from-black/50 before:to-transparent" : ""}`;
          return (
            <li key={b.id}>
              {b.ctaHref ? (
                <Link href={b.ctaHref} className={cls}><PromoInner b={b} /></Link>
              ) : (
                <div className={cls}><PromoInner b={b} /></div>
              )}
            </li>
          );
        })}
      </ul>
    </Container>
  );
}
