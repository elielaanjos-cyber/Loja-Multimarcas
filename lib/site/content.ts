import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db";
import { SITE_TAG } from "@/lib/site/cache";
import { DEFAULT_SETTINGS, readSettings, SETTINGS_KEY, type SiteSettings } from "@/lib/site/settings-schema";
import type { SiteBanner } from "@/lib/site/types";

/**
 * Leitura (com cache) do conteúdo editável pelo painel. NUNCA lança: com o banco fora, devolve os padrões
 * (configurações) ou nenhuma lista (banners) com vida curta, para a loja continuar no ar.
 * Mesma regra de lib/catalog.ts: nada de erro lançado dentro de `use cache`.
 */
const LIFE = { stale: 60, revalidate: 300, expire: 3600 } as const;
/** Falha: renova logo, mas não é um "buraco dinâmico" (expire >= 5 min), para não quebrar o pré-render. */
const FAILURE_LIFE = { stale: 30, revalidate: 30, expire: 600 } as const;

export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const row = await getDb().siteSetting.findUnique({ where: { key: SETTINGS_KEY } });
    cacheLife(LIFE);
    return readSettings(row?.value ?? null);
  } catch (error) {
    console.error(`[site] configurações indisponíveis: ${(error as Error).name}`);
    cacheLife(FAILURE_LIFE);
    return DEFAULT_SETTINGS;
  }
}

export async function getHomeBanners(placement: "HERO" | "PROMO"): Promise<SiteBanner[]> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const rows = await getDb().banner.findMany({
      where: { placement, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, eyebrow: true, title: true, subtitle: true, ctaLabel: true, ctaHref: true, imageUrl: true, mobileImageUrl: true, style: true },
    });
    cacheLife(LIFE);
    return rows;
  } catch (error) {
    console.error(`[site] banners indisponíveis: ${(error as Error).name}`);
    cacheLife(FAILURE_LIFE);
    return [];
  }
}
