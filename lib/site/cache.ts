import { updateTag } from "next/cache";

/** Tag de cache do conteúdo editável do site (configurações e banners). Separada do catálogo. */
export const SITE_TAG = "site";

/** Expira na hora as configurações/banners em cache. Só dentro de Server Actions (regra do `updateTag`). */
export function expireSiteNow() {
  updateTag(SITE_TAG);
}
