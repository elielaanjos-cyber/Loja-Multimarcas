import "server-only";
import { getDb } from "@/lib/db";
import { CatalogUnavailableError } from "@/lib/catalog-errors";

/** Leituras do painel para o conteúdo do site (sem cache: o painel sempre vê o estado atual). */
async function wrap<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    console.error(`[admin] leitura de conteúdo falhou: ${(error as Error).name}`);
    throw new CatalogUnavailableError("Banco indisponível.");
  }
}

export type AdminBanner = Awaited<ReturnType<typeof queryAdminBanners>>[number];

export function queryAdminBanners() {
  return wrap(() => getDb().banner.findMany({ orderBy: [{ placement: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] }));
}

export function queryAdminBanner(id: string) {
  return wrap(() => getDb().banner.findUnique({ where: { id } }));
}
