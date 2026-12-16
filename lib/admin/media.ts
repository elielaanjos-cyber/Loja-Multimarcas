import "server-only";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { MEDIA_MAX_BYTES, mediaPath, sniffImageType } from "@/lib/admin/media-format";

/**
 * Imagens enviadas pelo painel, guardadas no PostgreSQL (tabela media_files) e servidas por app/media/[id]/route.ts.
 * AUTORIZAÇÃO NÃO É FEITA AQUI: só o Route Handler de upload e as actions do painel (ambos com requireAdmin()) usam a escrita.
 */
export type SaveResult = { ok: true; id: string; url: string } | { ok: false; message: string };

export async function saveMedia(input: { name: string; bytes: Uint8Array; width?: number; height?: number }): Promise<SaveResult> {
  if (input.bytes.length === 0) return { ok: false, message: "Arquivo vazio." };
  if (input.bytes.length > MEDIA_MAX_BYTES) return { ok: false, message: "Imagem muito grande (máximo 8 MB)." };
  const mimeType = sniffImageType(input.bytes);
  if (!mimeType) return { ok: false, message: "Formato não aceito. Envie JPG, PNG, WEBP, GIF ou AVIF." };
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const db = getDb();
  const existing = await db.mediaFile.findUnique({ where: { sha256 }, select: { id: true } });
  if (existing) return { ok: true, id: existing.id, url: mediaPath(existing.id) };
  const dim = (n?: number) => (n && Number.isInteger(n) && n > 0 && n < 20000 ? n : null);
  const name = input.name.normalize("NFKC").replace(/[\u0000-\u001f]/g, "").slice(0, 120) || "imagem";
  const created = await db.mediaFile.create({
    data: { name, mimeType, size: input.bytes.length, width: dim(input.width), height: dim(input.height), sha256, data: Buffer.from(input.bytes) },
    select: { id: true },
  });
  return { ok: true, id: created.id, url: mediaPath(created.id) };
}

/** Leitura pública (a rota /media/<id>). */
export async function readMedia(id: string) {
  return getDb().mediaFile.findUnique({ where: { id }, select: { data: true, mimeType: true } });
}

export interface MediaListItem {
  id: string;
  url: string;
  name: string;
  size: number;
  width: number | null;
  height: number | null;
  createdAt: Date;
  usedBy: string[];
}

/** Onde cada imagem é usada (produtos, marcas, banners, logotipo), para o painel avisar antes de apagar. */
async function usageMap(): Promise<Map<string, string[]>> {
  const db = getDb();
  const [products, brands, banners, settings] = await Promise.all([
    db.product.findMany({ select: { name: true, images: true } }),
    db.brand.findMany({ where: { logo: { startsWith: "/media/" } }, select: { name: true, logo: true } }),
    db.banner.findMany({ select: { title: true, eyebrow: true, imageUrl: true, mobileImageUrl: true } }),
    db.siteSetting.findMany({ select: { value: true } }),
  ]);
  const map = new Map<string, string[]>();
  const add = (url: string | null | undefined, label: string) => {
    if (!url?.startsWith("/media/")) return;
    const list = map.get(url) ?? [];
    if (!list.includes(label)) list.push(label);
    map.set(url, list);
  };
  for (const p of products) for (const img of p.images) add(img, `Produto: ${p.name}`);
  for (const b of brands) add(b.logo, `Marca: ${b.name}`);
  for (const b of banners) {
    const label = `Banner: ${b.title || b.eyebrow || "sem título"}`;
    add(b.imageUrl, label);
    add(b.mobileImageUrl, label);
  }
  for (const s of settings) for (const m of JSON.stringify(s.value).matchAll(/\/media\/[a-z0-9]+/g)) add(m[0], "Configurações do site");
  return map;
}

export async function listMedia(): Promise<MediaListItem[]> {
  const [rows, usage] = await Promise.all([
    getDb().mediaFile.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, size: true, width: true, height: true, createdAt: true } }),
    usageMap(),
  ]);
  return rows.map((r) => ({ ...r, url: mediaPath(r.id), usedBy: usage.get(mediaPath(r.id)) ?? [] }));
}

export async function deleteMedia(id: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const usage = await usageMap();
  const used = usage.get(mediaPath(id));
  if (used?.length) return { ok: false, message: `Esta imagem ainda está em uso (${used.join("; ")}). Troque-a nesses lugares antes de apagar.` };
  const deleted = await getDb().mediaFile.deleteMany({ where: { id } });
  return deleted.count ? { ok: true } : { ok: false, message: "Imagem não encontrada." };
}
