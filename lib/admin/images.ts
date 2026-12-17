import { MEDIA_PATH_RE } from "@/lib/admin/media-format";

/**
 * Imagens por referência ou enviada pelo painel (/media/<id>): URL https ou caminho local de `public/` (ex.: /produtos/whey.jpg).
 * Preferir o envio pelo painel: uma imagem de outro site faz o navegador do cliente falar com aquele site.
 * Nunca Base64/`data:`/`javascript:`. A existência de arquivos locais é conferida no servidor (lib/admin/service.ts).
 */
const LOCAL_IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif|svg)$/i;

export const isLocalImage = (ref: string) => ref.startsWith("/");

/** Imagem enviada pelo painel (guardada no banco e servida em /media/<id>). */
export const isMediaImage = (ref: string) => MEDIA_PATH_RE.test(ref);

/** `null` = válida; senão, a mensagem (em português) do motivo. */
export function validateImageRef(ref: string): string | null {
  if (ref.length > 500) return "endereço muito longo (máximo 500 caracteres).";
  if (isMediaImage(ref)) return null;
  if (isLocalImage(ref)) {
    if (ref.startsWith("//") || ref.includes("..") || ref.includes("\\") || /[\u0000-\u001f?#]/.test(ref)) return "caminho local inválido.";
    if (!LOCAL_IMAGE_EXT.test(ref)) return "o caminho local deve apontar para uma imagem (.png, .jpg, .webp, .avif, .gif ou .svg).";
    return null;
  }
  try {
    const url = new URL(ref);
    // Só https: imagem por http deixa a página "não segura" e pode ser trocada no caminho por quem controla a rede.
    if (url.protocol !== "https:") return "use um endereço que comece com https:// (ou envie a imagem pelo painel).";
    if (url.username || url.password) return "a URL não pode conter usuário ou senha.";
    return null;
  } catch {
    return "informe uma URL https válida ou um caminho local que comece com / (ex.: /produtos/whey.jpg).";
  }
}
