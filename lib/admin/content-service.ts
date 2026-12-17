import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { BannerInput } from "@/lib/admin/content-schemas";
import { deleteMedia } from "@/lib/admin/media";
import { readSettings, settingsSchema, SETTINGS_KEY, type SiteSettings } from "@/lib/site/settings-schema";

/**
 * Escrita do conteúdo do site (banners, configurações, imagens) e EXCLUSÕES pedidas explicitamente pelo dono da loja.
 * Separado de lib/admin/service.ts, que por regra nunca apaga registros.
 * AUTORIZAÇÃO NÃO É FEITA AQUI: só lib/admin/content-actions.ts (que chama requireAdmin() primeiro) e os testes importam este módulo.
 */
export type Outcome = { ok: true; id?: string } | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

const gone = (what: string): Outcome => ({ ok: false, message: `${what} não encontrado(a). Atualize a página.` });

// ---------- banners ----------
export async function createBanner(input: BannerInput): Promise<Outcome> {
  const db = getDb();
  const sortOrder =
    input.sortOrder ?? ((await db.banner.aggregate({ where: { placement: input.placement }, _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 1;
  const created = await db.banner.create({ data: { ...input, sortOrder }, select: { id: true } });
  return { ok: true, id: created.id };
}

export async function updateBanner(id: string, input: BannerInput): Promise<Outcome> {
  const { sortOrder, ...data } = input;
  const r = await getDb().banner.updateMany({ where: { id }, data: { ...data, ...(sortOrder === null ? {} : { sortOrder }) } });
  return r.count ? { ok: true, id } : gone("Banner");
}

export async function setBannerActive(id: string, isActive: boolean): Promise<Outcome> {
  const r = await getDb().banner.updateMany({ where: { id }, data: { isActive } });
  return r.count ? { ok: true, id } : gone("Banner");
}

/** Sobe/desce um banner na ordem (troca com o vizinho do mesmo lugar). */
export async function moveBanner(id: string, direction: "up" | "down"): Promise<Outcome> {
  return getDb().$transaction(async (tx): Promise<Outcome> => {
    const banner = await tx.banner.findUnique({ where: { id }, select: { placement: true } });
    if (!banner) return gone("Banner");
    const list = await tx.banner.findMany({ where: { placement: banner.placement }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
    const i = list.findIndex((b) => b.id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= list.length) return { ok: true, id };
    [list[i], list[j]] = [list[j], list[i]];
    for (const [index, b] of list.entries()) await tx.banner.update({ where: { id: b.id }, data: { sortOrder: index + 1 } });
    return { ok: true, id };
  });
}

export async function deleteBanner(id: string): Promise<Outcome> {
  const r = await getDb().banner.deleteMany({ where: { id } });
  return r.count ? { ok: true } : gone("Banner");
}

// ---------- configurações ----------
export async function loadSettings(): Promise<SiteSettings> {
  const row = await getDb().siteSetting.findUnique({ where: { key: SETTINGS_KEY } });
  return readSettings(row?.value ?? null);
}

/** Aplica só os campos de uma seção do formulário sobre o que já está gravado e valida o conjunto. */
export async function saveSettings(patch: Partial<SiteSettings>): Promise<Outcome> {
  const current = await loadSettings();
  const parsed = settingsSchema.safeParse({ ...current, ...patch });
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[issue.path.join(".")] ??= []).push(issue.message);
    return { ok: false, message: "Revise os campos destacados.", fieldErrors };
  }
  const value = parsed.data as unknown as Prisma.InputJsonValue;
  await getDb().siteSetting.upsert({ where: { key: SETTINGS_KEY }, create: { key: SETTINGS_KEY, value }, update: { value } });
  return { ok: true };
}

// ---------- exclusões definitivas ----------
/** Apaga o produto e suas variantes (ON DELETE CASCADE). Carrinhos/favoritos guardados no navegador apenas deixam de achá-lo. */
export async function deleteProduct(id: string): Promise<Outcome> {
  const r = await getDb().product.deleteMany({ where: { id } });
  return r.count ? { ok: true } : gone("Produto");
}

export async function deleteVariant(id: string): Promise<Outcome> {
  return getDb().$transaction(async (tx): Promise<Outcome> => {
    const v = await tx.productVariant.findUnique({ where: { id }, select: { productId: true, isDefault: true } });
    if (!v) return gone("Variante");
    const others = await tx.productVariant.findMany({ where: { productId: v.productId, id: { not: id } }, orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }], select: { id: true, isActive: true } });
    if (others.length === 0) return { ok: false, message: "Esta é a única variante do produto. Para tirá-lo da loja, exclua ou desative o produto." };
    await tx.productVariant.delete({ where: { id } });
    if (v.isDefault) {
      const next = others.find((o) => o.isActive);
      if (next) await tx.productVariant.update({ where: { id: next.id }, data: { isDefault: true } });
      else await tx.product.update({ where: { id: v.productId }, data: { isActive: false } });
    }
    return { ok: true };
  });
}

export async function deleteBrand(id: string): Promise<Outcome> {
  const count = await getDb().product.count({ where: { brandId: id } });
  if (count > 0) return { ok: false, message: `Esta marca tem ${count} produto(s). Mude a marca desses produtos ou exclua-os antes (ou apenas desative a marca).` };
  const r = await getDb().brand.deleteMany({ where: { id } });
  return r.count ? { ok: true } : gone("Marca");
}

export async function deleteCategory(id: string): Promise<Outcome> {
  const count = await getDb().product.count({ where: { categoryId: id } });
  if (count > 0) return { ok: false, message: `Esta categoria tem ${count} produto(s). Mude a categoria desses produtos ou exclua-os antes (ou apenas desative a categoria).` };
  const r = await getDb().category.deleteMany({ where: { id } });
  return r.count ? { ok: true } : gone("Categoria");
}

export { deleteMedia };
