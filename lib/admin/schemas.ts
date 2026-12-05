import { z } from "zod";
import { goals as goalList } from "@/data/categories";
import { categoryIconKeys } from "@/lib/admin/category-icons";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/schemas";
import { slugify } from "@/lib/format";
import { MAX_IMAGES, MAX_NUTRITION_ROWS } from "@/lib/admin/constants";
import { validateImageRef } from "@/lib/admin/images";

/**
 * Validação do servidor para o painel (Zod, já instalado). Os schemas NÃO importam nada de servidor:
 * podem ser usados pelas Server Actions e pelos testes. Mensagens em português, sem detalhes internos.
 */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_HINT = "Use apenas letras minúsculas, números e hífens (ex.: whey-protein-900g).";

const clean = (v: string) => v.normalize("NFKC").trim();

// ---------- blocos reutilizáveis ----------
const requiredText = (label: string, min: number, max: number) =>
  z.string().transform(clean).pipe(z.string().min(min, `Informe ${label}.`).max(max, `Texto muito longo (máximo ${max} caracteres).`));

const optionalText = (max: number) =>
  z.string().transform(clean).pipe(z.string().max(max, `Texto muito longo (máximo ${max} caracteres).`)).transform((v) => (v === "" ? null : v));

/** Slug opcional no formulário: vazio => derivado do nome (ver `withSlug`). */
const slugField = z
  .string()
  .transform((v) => clean(v).toLowerCase())
  .pipe(z.string().max(100, "Slug muito longo (máximo 100 caracteres).").refine((v) => v === "" || SLUG_RE.test(v), SLUG_HINT));

/** "129,90" ou "129.90" -> "129.90". Sem separador de milhar. `null` = inválido (inclui negativos). */
export function parseMoney(value: string): string | null {
  const t = value.trim().replace(/\s/g, "");
  if (!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(t)) return null;
  return Number(t.replace(",", ".")).toFixed(2);
}
const MONEY_MSG = "Informe um valor válido, com vírgula ou ponto para os centavos (ex.: 129,90). Valores negativos não são aceitos.";

const price = z
  .string()
  .refine((v) => parseMoney(v) !== null, MONEY_MSG)
  .transform((v) => parseMoney(v) as string)
  .refine((v) => Number(v) > 0, "O preço deve ser maior que zero.");

const salePrice = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => v === "" || parseMoney(v) !== null, MONEY_MSG)
  .transform((v) => (v === "" ? null : (parseMoney(v) as string)));

/** Vazio = "não informado" (null); nunca 0. */
const stock = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => v === "" || /^\d{1,7}$/.test(v), "O estoque deve ser um número inteiro maior ou igual a zero (ou vazio, para \"não informado\").")
  .transform((v) => (v === "" ? null : Number(v)));

const sortOrder = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => v === "" || /^\d{1,6}$/.test(v), "A ordem deve ser um número inteiro maior ou igual a zero.")
  .transform((v) => (v === "" ? null : Number(v)));

const imageRef = z
  .string()
  .transform(clean)
  .superRefine((v, ctx) => {
    const problem = v === "" ? null : validateImageRef(v);
    if (problem) ctx.addIssue({ code: "custom", message: `Endereço de imagem inválido: ${problem}` });
  })
  .transform((v) => (v === "" ? null : v));

const imageList = z
  .string()
  .transform((v) => Array.from(new Set(v.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))))
  .pipe(
    z
      .array(z.string())
      .max(MAX_IMAGES, `Informe no máximo ${MAX_IMAGES} imagens.`)
      .superRefine((list, ctx) => {
        list.forEach((ref, i) => {
          const problem = validateImageRef(ref);
          if (problem) ctx.addIssue({ code: "custom", message: `Imagem ${i + 1}: ${problem}` });
        });
      }),
  );

const withSlug = <T extends { name: string; slug: string }>(d: T): T => ({ ...d, slug: d.slug || slugify(d.name) });
const slugMustExist = { message: "Não foi possível gerar um slug a partir do nome. Informe um slug válido.", path: ["slug"] as string[] };
const saleBelowPrice = { message: "O preço promocional deve ser menor que o preço.", path: ["salePrice"] as string[] };

/** Só o estoque (tela de estoque). Vazio = "não informado". */
export const stockSchema = z.object({ stock });

// ---------- variantes ----------
export const variantSchema = z
  .object({
    sku: z
      .string()
      .transform((v) => clean(v).toUpperCase())
      .pipe(
        z
          .string()
          .min(2, "Informe o SKU.")
          .max(64, "SKU muito longo (máximo 64 caracteres).")
          .regex(/^[A-Z0-9][A-Z0-9._-]*$/, "O SKU deve usar apenas letras, números, ponto, hífen e sublinhado."),
      ),
    size: optionalText(60),
    flavor: optionalText(60),
    price,
    salePrice,
    stock,
    isDefault: z.boolean(),
    isActive: z.boolean(),
  })
  .refine((d) => d.salePrice === null || Number(d.salePrice) < Number(d.price), saleBelowPrice);
export type VariantInput = z.output<typeof variantSchema>;

// ---------- marcas e categorias ----------
const entityBase = {
  name: requiredText("o nome", 2, 80),
  slug: slugField,
  description: optionalText(500),
  sortOrder,
  isActive: z.boolean(),
};
export const brandSchema = z
  .object({ ...entityBase, logo: imageRef })
  .transform(withSlug)
  .refine((d) => SLUG_RE.test(d.slug), slugMustExist);
export type BrandInput = z.output<typeof brandSchema>;

export const categorySchema = z
  .object({
    ...entityBase,
    icon: z.string().refine((v) => categoryIconKeys.some((key) => key === v), "Escolha um ícone da lista."),
  })
  .transform(withSlug)
  .refine((d) => SLUG_RE.test(d.slug), slugMustExist);
export type CategoryInput = z.output<typeof categorySchema>;

// ---------- produto ----------
const goalSlugs = goalList.map((g) => g.slug);

const tagList = z
  .string()
  .transform((v) => Array.from(new Set(v.split(/[,\n]/).map((t) => clean(t)).filter(Boolean))))
  .pipe(z.array(z.string().max(40, "Cada tag pode ter no máximo 40 caracteres.")).max(20, "Informe no máximo 20 tags."));

const productFields = z.object({
  name: requiredText("o nome do produto", 2, 150),
  slug: slugField,
  description: requiredText("a descrição", 1, 5000),
  brandId: z.string().trim().min(1, "Selecione a marca."),
  categoryId: z.string().trim().min(1, "Selecione a categoria."),
  weight: optionalText(40),
  images: imageList,
  goals: z.array(z.string()).refine((l) => l.every((g) => goalSlugs.includes(g)), "Objetivo inválido."),
  tags: tagList,
  ingredients: optionalText(5000),
  usage: optionalText(5000),
  nutritionServing: optionalText(80),
  nutritionPerContainer: optionalText(80),
  nutritionRows: z.string(),
  bestSeller: z.boolean(),
  isActive: z.boolean(),
  isDemo: z.boolean(),
  sortOrder,
});

export interface NutritionValue {
  servingSize: string;
  servingsPerContainer?: string;
  rows: { name: string; amount: string; dailyValue?: string }[];
}

/** "Proteína | 24 g | 48%" (uma por linha; %VD opcional). Nada é inventado: só o que foi digitado. */
export function parseNutrition(servingSize: string | null, perContainer: string | null, rowsText: string): { value: NutritionValue | null; errors: FieldErrors } {
  const lines = rowsText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!servingSize && !perContainer && lines.length === 0) return { value: null, errors: {} };
  const errors: FieldErrors = {};
  if (!servingSize) errors.nutritionServing = ["Informe a porção (ex.: 30 g) ou limpe todos os campos nutricionais."];
  if (lines.length === 0) errors.nutritionRows = ["Informe ao menos um nutriente ou limpe todos os campos nutricionais."];
  if (lines.length > MAX_NUTRITION_ROWS) errors.nutritionRows = [`Informe no máximo ${MAX_NUTRITION_ROWS} nutrientes.`];
  const rows: NutritionValue["rows"] = [];
  for (const [i, line] of lines.entries()) {
    const [name = "", amount = "", dailyValue = "", ...rest] = line.split("|").map((p) => p.trim());
    if (!name || !amount || rest.length || name.length > 80 || amount.length > 40 || dailyValue.length > 20) {
      errors.nutritionRows = [`Linha ${i + 1}: use o formato "Nome | Quantidade | %VD" (o %VD é opcional).`];
      break;
    }
    rows.push({ name, amount, ...(dailyValue ? { dailyValue } : {}) });
  }
  if (Object.keys(errors).length) return { value: null, errors };
  return { value: { servingSize: servingSize as string, ...(perContainer ? { servingsPerContainer: perContainer } : {}), rows }, errors: {} };
}

/** Texto do campo "nutrientes" a partir do valor salvo (para o formulário de edição). */
export function formatNutritionRows(value: unknown): string {
  const rows = (value as { rows?: unknown } | null)?.rows;
  if (!Array.isArray(rows)) return "";
  return rows
    .filter((r): r is { name: string; amount: string; dailyValue?: string } => typeof r?.name === "string" && typeof r?.amount === "string")
    .map((r) => [r.name, r.amount, r.dailyValue ?? ""].join(" | ").replace(/ \| $/, ""))
    .join("\n");
}

export type ProductInput = Omit<z.output<typeof productFields>, "nutritionServing" | "nutritionPerContainer" | "nutritionRows"> & {
  nutrition: NutritionValue | null;
};

export type ParseResult<T> = { ok: true; data: T } | { ok: false; fieldErrors: FieldErrors };

export function parseProduct(raw: z.input<typeof productFields>): ParseResult<ProductInput> {
  const parsed = productFields.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const { nutritionServing, nutritionPerContainer, nutritionRows, ...rest } = withSlug(parsed.data);
  const errors: FieldErrors = {};
  if (!SLUG_RE.test(rest.slug)) errors.slug = [slugMustExist.message];
  const nutrition = parseNutrition(nutritionServing, nutritionPerContainer, nutritionRows);
  Object.assign(errors, nutrition.errors);
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, data: { ...rest, nutrition: nutrition.value } };
}

export function parseWith<S extends z.ZodType>(schema: S, raw: unknown): ParseResult<z.output<S>> {
  const parsed = schema.safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, fieldErrors: fieldErrorsOf(parsed.error as z.ZodError) };
}
