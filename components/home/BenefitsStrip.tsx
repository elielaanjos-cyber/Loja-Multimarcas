import { Banknote, CreditCard, Gift, Heart, Layers, MessageCircle, ShieldCheck, ShoppingCart, SlidersHorizontal, Star, Truck, Percent, type LucideIcon } from "lucide-react";
import type { SiteSettings } from "@/lib/site/settings-schema";
import { Container } from "@/components/ui/Container";

const icons: Record<string, LucideIcon> = {
  layers: Layers,
  filter: SlidersHorizontal,
  heart: Heart,
  cart: ShoppingCart,
  truck: Truck,
  percent: Percent,
  shield: ShieldCheck,
  card: CreditCard,
  pix: Banknote,
  chat: MessageCircle,
  gift: Gift,
  star: Star,
};

/** Faixa de benefícios (editável em Painel > Aparência e textos). Exiba apenas políticas reais da loja. */
export function BenefitsStrip({ benefits }: { benefits: SiteSettings["benefits"] }) {
  if (benefits.length === 0) return null;
  return (
    <section aria-label="Diferenciais da loja" className="mt-6">
      <Container>
        <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0">
          {benefits.map((b) => {
            const Icon = icons[b.icon] ?? ShieldCheck;
            return (
              <li key={b.title} className="flex w-64 shrink-0 items-center gap-3 rounded-full bg-surface p-2 pr-5 shadow-sm lg:w-auto">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                  <Icon className="h-7 w-7" aria-hidden="true" />
                </span>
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
