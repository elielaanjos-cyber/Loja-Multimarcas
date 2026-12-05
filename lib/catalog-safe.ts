import { CatalogUnavailableError } from "@/lib/catalog-errors";

export type Attempt<T> = { ok: true; value: T } | { ok: false };

/**
 * Executa uma carga do catálogo e transforma CatalogUnavailableError em `{ ok: false }`.
 * Páginas dinâmicas usam isto para RENDERIZAR um estado "indisponível" em vez de lançar:
 * lançar erro genérico dentro do render retomado do PPR deixava a resposta aberta para sempre.
 * Qualquer outro erro (bug, dado incompleto) continua propagando para app/error.tsx.
 */
export async function attempt<T>(load: () => Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await load() };
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return { ok: false }; // já registrado em lib/catalog-queries
    throw error;
  }
}

/** Metadata para o estado indisponível: nunca indexar. */
export const unavailableMetadata = {
  title: "Catálogo temporariamente indisponível",
  robots: { index: false, follow: false },
} as const;
