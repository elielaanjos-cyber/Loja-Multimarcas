/** Leitura segura de `searchParams` do painel (valores desconhecidos caem no padrão; nada vai direto para o banco sem validação). */
export type SearchParams = Record<string, string | string[] | undefined>;

export const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

export function pageOf(v: string | string[] | undefined): number {
  const n = Number.parseInt(one(v) ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1;
}

export function oneOf<T extends string>(v: string | string[] | undefined, allowed: readonly T[], fallback: T): T {
  const value = one(v);
  return (allowed as readonly string[]).includes(value ?? "") ? (value as T) : fallback;
}
