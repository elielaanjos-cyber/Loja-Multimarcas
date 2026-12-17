import { Suspense } from "react";
import { getSiteSettings } from "@/lib/site/content";
import { themeCss } from "@/lib/site/settings-schema";
import { TopBars } from "@/components/layout/TopBars";

/** Cores escolhidas no painel (sobrescrevem os tokens de app/globals.css só quando diferem do padrão). */
async function ThemeStyleContent() {
  const css = themeCss((await getSiteSettings()).colors);
  return css ? <style>{css}</style> : null;
}

export function ThemeStyle() {
  return (
    <Suspense fallback={null}>
      <ThemeStyleContent />
    </Suspense>
  );
}

async function TopBarsContent() {
  const s = await getSiteSettings();
  return <TopBars threshold={s.freeShippingThreshold} announcements={s.announcements} />;
}

/** Faixas do topo configuradas no painel. Sob <Suspense>, como o cabeçalho (ver comentário em Header.tsx). */
export function SiteTopBars() {
  return (
    <Suspense fallback={null}>
      <TopBarsContent />
    </Suspense>
  );
}
