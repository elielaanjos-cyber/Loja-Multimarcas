/**
 * Imagens por referência (sem upload nesta etapa): URL http(s) ou caminho local de `public/` (ex.: /produtos/whey.jpg).
 * Nunca Base64/`data:`/`javascript:`. A existência de arquivos locais é conferida no servidor (lib/admin/service.ts).
 */
const LOCAL_IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif|svg)$/i;

export const isLocalImage = (ref: string) => ref.startsWith("/");

/** `null` = válida; senão, a mensagem (em português) do motivo. */
export function validateImageRef(ref: string): string | null {
  if (ref.length > 500) return "endereço muito longo (máximo 500 caracteres).";
  if (isLocalImage(ref)) {
    if (ref.startsWith("//") || ref.includes("..") || ref.includes("\\") || /[\u0000-\u001f?#]/.test(ref)) return "caminho local inválido.";
    if (!LOCAL_IMAGE_EXT.test(ref)) return "o caminho local deve apontar para uma imagem (.png, .jpg, .webp, .avif, .gif ou .svg).";
    return null;
  }
  try {
    const url = new URL(ref);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "use uma URL que comece com http:// ou https://.";
    if (url.username || url.password) return "a URL não pode conter usuário ou senha.";
    return null;
  } catch {
    return "informe uma URL http(s) válida ou um caminho local que comece com / (ex.: /produtos/whey.jpg).";
  }
}
