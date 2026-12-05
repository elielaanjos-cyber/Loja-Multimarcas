"use client";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import type { Banner } from "@/data/banners";

const INTERVAL_MS = 6000;

/** Carrossel com troca automática que pausa ao passar o mouse/focar, respeita prefers-reduced-motion e tem botão de pausa. */
export function HeroBanner({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const total = banners.length;
  const banner = banners[index];
  const go = (i: number) => setIndex((i + total) % total);

  useEffect(() => {
    if (userPaused || hovering || total < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % total), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [userPaused, hovering, total, index]);

  return (
    <section
      aria-roledescription="carrossel"
      aria-label="Campanhas em destaque"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={() => setHovering(false)}
      className={`relative overflow-hidden rounded-xl bg-gradient-to-br ${banner.gradient} text-white`}
    >
      <div className="flex min-h-56 flex-col justify-center gap-3 px-6 py-8 sm:min-h-72 sm:px-14" aria-live={userPaused || hovering ? "polite" : "off"}>
        <p className="text-xs font-bold uppercase tracking-widest text-red-300">{banner.eyebrow}</p>
        <h2 className="max-w-xl text-3xl font-black leading-tight sm:text-5xl">{banner.title}</h2>
        <p className="max-w-lg text-sm text-zinc-200 sm:text-base">{banner.subtitle}</p>
        <div>
          <ButtonLink href={banner.cta.href} variant="outline" className="mt-2 border-white bg-white uppercase tracking-wide text-zinc-900 hover:bg-zinc-100">
            {banner.cta.label}
          </ButtonLink>
        </div>
      </div>
      {total > 1 && (
        <>
          <button type="button" onClick={() => go(index - 1)} className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full sm:block bg-black/30 p-2 hover:bg-black/50">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Campanha anterior</span>
          </button>
          <button type="button" onClick={() => go(index + 1)} className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full sm:block bg-black/30 p-2 hover:bg-black/50">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Próxima campanha</span>
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2">
            {banners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Ir para a campanha ${i + 1} de ${total}`}
                aria-current={i === index}
                className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-2 bg-white/50"}`}
              />
            ))}
          </div>
          <button type="button" onClick={() => setUserPaused((p) => !p)} className="absolute bottom-2 right-3 rounded-full bg-black/30 p-1.5 hover:bg-black/50" aria-pressed={userPaused}>
            {userPaused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
            <span className="sr-only">{userPaused ? "Retomar troca automática" : "Pausar troca automática"}</span>
          </button>
        </>
      )}
    </section>
  );
}
