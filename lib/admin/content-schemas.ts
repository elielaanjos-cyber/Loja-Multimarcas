import { z } from "zod";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/schemas";
import { validateImageRef } from "@/lib/admin/images";
import { BANNER_STYLE_KEYS, type BannerStyleKey } from "@/lib/site/banner-styles";

/** Validação (pura, sem servidor) dos banners editados pelo painel. */
const clean = (v: string) => v.normalize("NFKC").trim();
const optionalText = (max: number) =>
  z.string().transform(clean).pipe(z.string().max(max, `Texto muito longo (máximo ${max} caracteres).`)).transform((v) => (v === "" ? null : v));

const image = z
  .string()
  .transform(clean)
  .superRefine((v, ctx) => {
    if (v === "") return;
    const problem = validateImageRef(v);
    if (problem) ctx.addIssue({ code: "custom", message: `Imagem inválida: ${problem}` });
  })
  .transform((v) => (v === "" ? null : v));

/** Link do banner: caminho interno ("/products?sale=1") ou URL http(s). */
export function validateHref(v: string): string | null {
  if (v.startsWith("/")) return v.startsWith("//") || /[\u0000-\u001f\\]/.test(v) ? "Link interno inválido." : null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? null : "Use um link que comece com / ou https://.";
  } catch {
    return "Use um link interno (ex.: /products?sale=1) ou um endereço completo (https://…).";
  }
}
export const hrefField = z
  .string()
  .transform(clean)
  .pipe(z.string().max(300, "Link muito longo."))
  .superRefine((v, ctx) => {
    if (v === "") return;
    const problem = validateHref(v);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  })
  .transform((v) => (v === "" ? null : v));

export const bannerSchema = z
  .object({
    placement: z.enum(["HERO", "PROMO"], "Escolha onde o banner aparece."),
    eyebrow: optionalText(40),
    title: optionalText(120),
    subtitle: optionalText(200),
    ctaLabel: optionalText(40),
    ctaHref: hrefField,
    imageUrl: image,
    mobileImageUrl: image,
    style: z.enum(BANNER_STYLE_KEYS as [BannerStyleKey, ...BannerStyleKey[]], "Escolha uma cor de fundo."),
    isActive: z.boolean(),
    sortOrder: z
      .string()
      .transform((v) => v.trim())
      .refine((v) => v === "" || /^\d{1,6}$/.test(v), "Use um número inteiro (ex.: 1, 2, 3).")
      .transform((v) => (v === "" ? null : Number(v))),
  })
  .superRefine((b, ctx) => {
    if (!b.imageUrl && !b.title) ctx.addIssue({ code: "custom", path: ["title"], message: "Envie uma imagem ou escreva um título: o banner não pode ficar vazio." });
    if (b.ctaLabel && !b.ctaHref) ctx.addIssue({ code: "custom", path: ["ctaHref"], message: "Informe para onde o botão leva." });
  });

export type BannerInput = z.infer<typeof bannerSchema>;

export function parseBanner(raw: unknown): { ok: true; data: BannerInput } | { ok: false; fieldErrors: FieldErrors } {
  const r = bannerSchema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, fieldErrors: fieldErrorsOf(r.error) };
}
