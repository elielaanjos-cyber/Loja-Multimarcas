"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Truck } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useHydrated } from "@/hooks/useHydrated";
import { formatBRL } from "@/lib/format";

/**
 * Faixa de frete grátis: só aparece quando o valor de frete grátis foi configurado no painel.
 * Mostra quanto falta no carrinho (lido do navegador, por isso só depois da hidratação).
 */
function FreeShippingBar({ threshold }: { threshold: number }) {
  const { subtotal } = useCart();
  const hydrated = useHydrated();
  const remaining = hydrated ? Math.max(0, threshold - subtotal) : threshold;
  return (
    <div className="bg-brand-strong px-4 py-1.5 text-center text-xs text-white sm:text-sm">
      <p className="inline-flex items-center gap-2">
        <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
        {remaining > 0 ? (
          <span>
            Adicione <strong>{formatBRL(remaining)}</strong> ao carrinho para ter <strong>FRETE GRÁTIS</strong>
          </span>
        ) : (
          <strong>Você ganhou FRETE GRÁTIS!</strong>
        )}
      </p>
    </div>
  );
}

/** Faixa rolante de avisos (pausa no hover; parada para quem prefere menos movimento). */
function AnnouncementMarquee({ items }: { items: string[] }) {
  const loop = [...items, ...items, ...items, ...items];
  return (
    <div className="overflow-hidden bg-zinc-900 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white sm:text-xs" role="region" aria-label="Avisos da loja">
      <p className="sr-only">{items.join(" · ")}</p>
      <div className="animate-marquee flex w-max motion-reduce:w-full motion-reduce:justify-center" aria-hidden="true">
        {[loop, loop].map((group, g) => (
          <ul key={g} className={`flex shrink-0 ${g === 1 ? "motion-reduce:hidden" : ""}`}>
            {group.map((text, i) => (
              <li key={i} className={`px-10 ${i >= items.length ? "motion-reduce:hidden" : ""}`}>
                {text}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Barra de campanha com contagem regressiva. Some quando `endsAt` passa ou é inválido. */
export type Campaign = { title: string; subtitle?: string; href?: string; endsAt: string } | null;

export function CampaignBar({ campaign }: { campaign: Campaign }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!campaign) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [campaign]);

  if (!campaign || now === null) return null;
  const end = Date.parse(campaign.endsAt);
  if (Number.isNaN(end) || end <= now) return null;

  const total = Math.floor((end - now) / 1000);
  const parts = [
    { value: Math.floor(total / 86400), label: "dias" },
    { value: Math.floor((total % 86400) / 3600), label: "horas" },
    { value: Math.floor((total % 3600) / 60), label: "min" },
    { value: total % 60, label: "seg" },
  ];
  const body = (
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-1 px-4 py-2 sm:justify-between sm:px-6 lg:px-8">
      <p className="text-sm font-black uppercase tracking-wide sm:text-base">{campaign.title}</p>
      {campaign.subtitle && <p className="hidden text-sm md:block">{campaign.subtitle}</p>}
      <p className="flex items-center gap-1.5" aria-label={`Termina em ${parts.map((p) => `${p.value} ${p.label}`).join(", ")}`}>
        {parts.map((p, i) => (
          <span key={p.label} className="flex items-center gap-1.5" aria-hidden="true">
            <span className={`flex min-w-11 flex-col items-center rounded-md px-1.5 py-0.5 leading-tight ${i === 0 ? "bg-amber-400 text-zinc-900" : "bg-white/15"}`}>
              <span className="text-sm font-extrabold tabular-nums">{pad(p.value)}</span>
              <span className="text-[9px] uppercase">{p.label}</span>
            </span>
            {i < parts.length - 1 && <span className="font-bold">:</span>}
          </span>
        ))}
      </p>
    </div>
  );
  return (
    <div className="bg-brand-strong text-white">
      {campaign.href ? (
        <Link href={campaign.href} className="block hover:bg-white/5">
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

/** Faixas acima do cabeçalho (rolam com a página; o cabeçalho continua fixo). Conteúdo vem do painel (Aparência e textos). */
export function TopBars({ threshold, announcements }: { threshold: number | null; announcements: string[] }) {
  const items = announcements.filter(Boolean);
  return (
    <>
      {threshold !== null && threshold > 0 && <FreeShippingBar threshold={threshold} />}
      {items.length > 0 && <AnnouncementMarquee items={items} />}
    </>
  );
}
