/**
 * Regras puras das imagens enviadas pelo painel (sem servidor): tipos aceitos, tamanho máximo e detecção do formato
 * pelos primeiros bytes (nunca confia na extensão nem no Content-Type enviado). SVG não é aceito (pode conter script).
 */
export const MEDIA_MAX_BYTES = 8 * 1024 * 1024;
export const MEDIA_PATH_RE = /^\/media\/[a-z0-9]{20,40}$/;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"] as const;

export function sniffImageType(bytes: Uint8Array): (typeof ACCEPTED_IMAGE_TYPES)[number] | null {
  const at = (i: number) => bytes[i];
  const ascii = (start: number, s: string) => [...s].every((c, i) => at(start + i) === c.charCodeAt(0));
  if (bytes.length < 12) return null;
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (at(0) === 0x89 && ascii(1, "PNG")) return "image/png";
  if (ascii(0, "GIF8")) return "image/gif";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  if (ascii(4, "ftyp") && (ascii(8, "avif") || ascii(8, "avis"))) return "image/avif";
  return null;
}

export const mediaPath = (id: string) => `/media/${id}`;
