import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/Container";
import type { Banner } from "@/data/banners";

export function PromoBanners({ banners }: { banners: Banner[] }) {
  return (
    <Container className="mt-8">
      <ul className="grid gap-4 sm:grid-cols-2">
        {banners.map((b) => (
          <li key={b.id}>
            <Link href={b.cta.href} className={`group flex min-h-40 items-center justify-between gap-4 rounded-xl bg-gradient-to-br ${b.gradient} p-6 text-white`}>
              <span>
                <span className="block text-xs font-bold uppercase tracking-widest text-white/80">{b.eyebrow}</span>
                <span className="mt-1 block text-2xl font-black uppercase italic leading-tight">{b.title}</span>
                <span className="mt-1 block text-sm text-zinc-200">{b.subtitle}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-sm font-bold uppercase tracking-wide">
                <span className="hidden sm:inline">{b.cta.label}</span>
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}
