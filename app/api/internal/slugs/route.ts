import { getSlugManifest } from "@/lib/catalog";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/**
 * Manifesto de slugs válidos consumido pelo proxy (que não pode usar Prisma).
 * Lê um cabeçalho da requisição de propósito: isso o torna dinâmico (sem isso o Next o
 * pré-renderizaria no build e congelaria a lista). A consulta em si fica em cache com tag.
 * Falha do banco => 503 (o proxy trata como "não sei", nunca como "não existe").
 */
export async function GET(request: Request) {
  request.headers.get("x-slug-manifest");
  try {
    return Response.json(await getSlugManifest(), { headers });
  } catch {
    return Response.json({ error: "catalog_unavailable" }, { status: 503, headers });
  }
}
