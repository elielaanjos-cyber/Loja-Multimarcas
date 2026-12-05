import { revalidateTag, updateTag } from "next/cache";

/**
 * Tags de cache do catálogo. Cada função de lib/catalog.ts marca seu resultado com `all` + uma tag específica.
 * Estratégia de invalidação (para o futuro painel administrativo):
 *  - Server Action que precisa que o admin veja a própria alteração na hora: `updateTag(CATALOG_TAGS.all)`
 *    (só funciona dentro de Server Actions; expira o cache imediatamente).
 *  - Route Handler/webhook/outros contextos: `revalidateCatalog()` abaixo (stale-while-revalidate).
 *  - Sem invalidação manual, os dados se renovam sozinhos: ver CATALOG_CACHE_LIFE.
 */
export const CATALOG_TAGS = {
  all: "catalog",
  brands: "catalog:brands",
  categories: "catalog:categories",
  products: "catalog:products",
  slugs: "catalog:slugs",
} as const;

export const productTag = (slug: string) => `catalog:product:${slug}`;

/**
 * Janela de cache: renova em segundo plano a cada 5 min e nunca serve dado com mais de 1 h.
 * Assim, uma alteração direta no banco nunca fica invisível indefinidamente.
 */
export const CATALOG_CACHE_LIFE = { stale: 60, revalidate: 300, expire: 3600 } as const;

/** Resultado de FALHA (banco fora): vida mínima, para nunca ficar cacheado. `revalidate`/`expire` curtos = "buraco dinâmico", fora dos prerenders. */
export const CATALOG_FAILURE_LIFE = { stale: 0, revalidate: 1, expire: 2 } as const;

/** Invalida o catálogo (ou parte dele). `max` = serve o cache antigo enquanto recarrega (API atual do Next 16). */
export function revalidateCatalog(scope: keyof typeof CATALOG_TAGS | { productSlug: string } = "all") {
  const tag = typeof scope === "string" ? CATALOG_TAGS[scope] : productTag(scope.productSlug);
  revalidateTag(tag, "max");
}

/**
 * Expira IMEDIATAMENTE todo o catálogo público (produtos, marcas, categorias e o manifesto de slugs).
 * SÓ pode ser chamada dentro de uma Server Action (regra do `updateTag` do Next 16): é o que o painel
 * administrativo faz após gravar no banco, para a loja pública refletir a alteração na próxima leitura.
 * (O manifesto de slugs em memória do proxy.ts tem sua própria janela de ~10 s para slugs novos: ver README.)
 */
export function expireCatalogNow() {
  updateTag(CATALOG_TAGS.all);
}
