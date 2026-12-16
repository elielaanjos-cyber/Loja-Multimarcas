import { readMedia } from "@/lib/admin/media";

/**
 * Imagens enviadas pelo painel. O conteúdo de um id nunca muda (trocar a imagem gera outro id), então o cache é longo e imutável.
 * Content-Type vem do formato detectado no upload (nunca do cliente) + nosniff (cabeçalho global): o navegador não interpreta como HTML.
 */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{20,40}$/.test(id)) return new Response("Not found", { status: 404 });
  let file;
  try {
    file = await readMedia(id);
  } catch (error) {
    console.error(`[media] falha ao ler: ${(error as Error).name}`);
    return new Response("Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!file) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
