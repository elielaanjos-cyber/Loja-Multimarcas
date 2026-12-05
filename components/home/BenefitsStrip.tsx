import { Heart, Layers, ShieldCheck, ShoppingCart, SlidersHorizontal, Truck, Percent, type LucideIcon } from "lucide-react";
import { siteConfig } from "@/data/site";
import { Container } from "@/components/ui/Container";

const icons: Record<string, LucideIcon> = {
  layers: Layers,
  filter: SlidersHorizontal,
  heart: Heart,
  cart: ShoppingCart,
  truck: Truck,
  percent: Percent,
  shield: ShieldCheck,
};

/** Faixa de benefícios. O conteúdo vem de siteConfig.benefits: exiba apenas políticas reais da loja. */
export function BenefitsStrip() {
  if (siteConfig.benefits.length === 0) return null;
  return (
    <section aria-label="Diferenciais da loja" className="mt-6 border-y border-line bg-surface-muted">
      <Container>
        <ul className="flex gap-6 overflow-x-auto py-4 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible">
          {siteConfig.benefits.map((b) => {
            const Icon = icons[b.icon] ?? ShieldCheck;
            return (
              <li key={b.title} className="flex w-60 shrink-0 items-center gap-3 lg:w-auto">
                <Icon className="h-7 w-7 shrink-0 text-accent" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold leading-tight">{b.title}</p>
                  <p className="text-xs text-ink-muted">{b.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
