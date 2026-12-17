"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth/action-state";
import type { FieldErrors } from "@/lib/auth/schemas";
import { ADMIN_DENIAL_MESSAGES, requireAdmin } from "@/lib/auth/admin";
import { recordAdminAction } from "@/lib/admin/audit";
import { expireCatalogNow } from "@/lib/catalog-cache";
import { brandSchema, categorySchema, parseProduct, parseWith, stockSchema, variantSchema } from "@/lib/admin/schemas";
import * as service from "@/lib/admin/service";

/**
 * Server Actions do painel. Cada uma é um endpoint POST público do ponto de vista da rede: quem a chamar diretamente
 * (sem passar pelas páginas) passa pelas MESMAS verificações. Ordem fixa em todas:
 *   1. requireAdmin()  — sessão válida no banco + papel ADMIN (nunca confia em campo do formulário);
 *   2. validação no servidor (Zod);
 *   3. regra de negócio/transação (lib/admin/service.ts);
 *   4. afterWrite() — registro da ação (quem fez o quê) + expireCatalogNow() (a loja pública reflete a alteração)
 *      + atualização das telas do painel.
 * Este arquivo só exporta funções assíncronas (exigência de "use server"); helpers ficam privados.
 */
const GENERIC = "Não foi possível salvar agora. Tente novamente em instantes.";
const REVIEW = "Revise os campos destacados.";

/** Depois de gravar: registra a ação, expira o catálogo público e re-renderiza as telas do painel (que não usam cache). */
async function afterWrite(action: string, target?: string | null) {
  await recordAdminAction(action, target);
  expireCatalogNow();
  revalidatePath("/admin", "layout");
}

const str = (fd: FormData, key: string): string => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};
const flag = (fd: FormData, key: string): boolean => fd.get(key) === "on";
const logFailure = (action: string, error: unknown) => console.error(`[admin] falha em ${action}: ${(error as Error).name}`);

/** Devolve o estado de recusa, ou `null` quando o chamador é ADMIN. */
async function deny(): Promise<FormState | null> {
  const auth = await requireAdmin();
  return auth.ok ? null : { message: ADMIN_DENIAL_MESSAGES[auth.reason] };
}

const withPrefix = (errors: FieldErrors, prefix: string): FieldErrors =>
  Object.fromEntries(Object.entries(errors).map(([k, v]) => [`${prefix}${k}`, v]));

/** Copia os campos de texto para repovoar o formulário (nunca há senha/segredo aqui). */
function snapshot(fd: FormData, keys: string[], flags: string[] = [], multi: string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keys) out[k] = str(fd, k);
  for (const k of flags) out[k] = flag(fd, k) ? "on" : "";
  for (const k of multi) out[k] = fd.getAll(k).filter((v): v is string => typeof v === "string").join(",");
  return out;
}

function failed(result: service.Failure, values: Record<string, string>): FormState {
  return { message: result.message ?? REVIEW, fieldErrors: result.fieldErrors, values };
}

// ---------- produtos ----------
const PRODUCT_KEYS = ["name", "slug", "description", "brandId", "categoryId", "weight", "images", "tags", "ingredients", "usage", "nutritionServing", "nutritionPerContainer", "nutritionRows", "sortOrder"];
const PRODUCT_FLAGS = ["bestSeller", "isActive", "isDemo"];
const INITIAL_VARIANT_KEYS = ["v_sku", "v_size", "v_flavor", "v_price", "v_salePrice", "v_stock"];

function readProductRaw(fd: FormData) {
  return {
    name: str(fd, "name"),
    slug: str(fd, "slug"),
    description: str(fd, "description"),
    brandId: str(fd, "brandId"),
    categoryId: str(fd, "categoryId"),
    weight: str(fd, "weight"),
    images: str(fd, "images"),
    goals: fd.getAll("goals").filter((v): v is string => typeof v === "string"),
    tags: str(fd, "tags"),
    ingredients: str(fd, "ingredients"),
    usage: str(fd, "usage"),
    nutritionServing: str(fd, "nutritionServing"),
    nutritionPerContainer: str(fd, "nutritionPerContainer"),
    nutritionRows: str(fd, "nutritionRows"),
    bestSeller: flag(fd, "bestSeller"),
    isActive: flag(fd, "isActive"),
    isDemo: flag(fd, "isDemo"),
    sortOrder: str(fd, "sortOrder"),
  };
}

export async function createProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const values = snapshot(formData, [...PRODUCT_KEYS, ...INITIAL_VARIANT_KEYS], PRODUCT_FLAGS, ["goals"]);
  const product = parseProduct(readProductRaw(formData));
  // A primeira variante nasce ativa e padrão: um produto não pode ser criado sem variante.
  const variant = parseWith(variantSchema, {
    sku: str(formData, "v_sku"),
    size: str(formData, "v_size"),
    flavor: str(formData, "v_flavor"),
    price: str(formData, "v_price"),
    salePrice: str(formData, "v_salePrice"),
    stock: str(formData, "v_stock"),
    isDefault: true,
    isActive: true,
  });
  if (!product.ok || !variant.ok) {
    return { message: REVIEW, values, fieldErrors: { ...(product.ok ? {} : product.fieldErrors), ...(variant.ok ? {} : withPrefix(variant.fieldErrors, "v_")) } };
  }
  let result;
  try {
    result = await service.createProduct(product.data, variant.data);
  } catch (error) {
    logFailure("cadastro de produto", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Criou produto", product.data.name);
  redirect(`/admin/produtos/${result.id}?criado=1`);
}

export async function updateProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const id = str(formData, "id");
  const values = snapshot(formData, PRODUCT_KEYS, PRODUCT_FLAGS, ["goals"]);
  const product = parseProduct(readProductRaw(formData));
  if (!id) return { message: "Produto inválido.", values };
  if (!product.ok) return { message: REVIEW, fieldErrors: product.fieldErrors, values };
  let result;
  try {
    result = await service.updateProduct(id, product.data);
  } catch (error) {
    logFailure("edição de produto", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Editou produto", product.data.name);
  return { ok: true, message: "Produto salvo. A loja já reflete as alterações.", values };
}

/** Ativar/desativar produto (desativação lógica). Campos: `id` e `active` ("1" ativa, "0" desativa). */
export async function setProductActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const id = str(formData, "id");
  const active = str(formData, "active") === "1";
  if (!id) return { message: "Produto inválido." };
  let result;
  try {
    result = await service.setProductActive(id, active);
  } catch (error) {
    logFailure("ativação de produto", error);
    return { message: GENERIC };
  }
  if (!result.ok) return { message: result.message ?? REVIEW, fieldErrors: result.fieldErrors };
  await afterWrite(active ? "Ativou produto" : "Desativou produto", id);
  return { ok: true, message: active ? "Produto ativado: já aparece na loja." : "Produto desativado: saiu da loja (continua cadastrado)." };
}

// ---------- variantes ----------
const VARIANT_KEYS = ["sku", "size", "flavor", "price", "salePrice", "stock"];
const VARIANT_FLAGS = ["isDefault", "isActive"];

const readVariantRaw = (fd: FormData) => ({
  sku: str(fd, "sku"),
  size: str(fd, "size"),
  flavor: str(fd, "flavor"),
  price: str(fd, "price"),
  salePrice: str(fd, "salePrice"),
  stock: str(fd, "stock"),
  isDefault: flag(fd, "isDefault"),
  isActive: flag(fd, "isActive"),
});

const groupNote = (n: number, size: string | null) =>
  n > 0 ? ` O preço também foi aplicado a ${n} outra(s) variante(s) ${size ? `de ${size}` : "sem tamanho"}: o preço é único por tamanho.` : "";

export async function createVariantAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const productId = str(formData, "productId");
  const values = snapshot(formData, VARIANT_KEYS, VARIANT_FLAGS);
  const parsed = parseWith(variantSchema, readVariantRaw(formData));
  if (!productId) return { message: "Produto inválido.", values };
  if (!parsed.ok) return { message: REVIEW, fieldErrors: parsed.fieldErrors, values };
  let result;
  try {
    result = await service.createVariant(productId, parsed.data);
  } catch (error) {
    logFailure("cadastro de variante", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Criou variante", productId);
  return { ok: true, message: `Variante cadastrada.${groupNote(result.groupUpdated, parsed.data.size)}` };
}

export async function updateVariantAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const variantId = str(formData, "variantId");
  const values = snapshot(formData, VARIANT_KEYS, VARIANT_FLAGS);
  const parsed = parseWith(variantSchema, readVariantRaw(formData));
  if (!variantId) return { message: "Variante inválida.", values };
  if (!parsed.ok) return { message: REVIEW, fieldErrors: parsed.fieldErrors, values };
  let result;
  try {
    result = await service.updateVariant(variantId, parsed.data);
  } catch (error) {
    logFailure("edição de variante", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Editou variante", variantId);
  return { ok: true, message: `Variante salva.${groupNote(result.groupUpdated, parsed.data.size)}`, values };
}

// ---------- estoque ----------
/** Tela de estoque: altera só a quantidade de UMA variante. Vazio = "não informado". */
export async function updateStockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const variantId = str(formData, "variantId");
  const values = { stock: str(formData, "stock") };
  const parsed = parseWith(stockSchema, values);
  if (!variantId) return { message: "Variante inválida.", values };
  if (!parsed.ok) return { message: parsed.fieldErrors.stock?.[0] ?? REVIEW, fieldErrors: parsed.fieldErrors, values };
  let result;
  try {
    result = await service.updateVariantStock(variantId, parsed.data.stock);
  } catch (error) {
    logFailure("atualização de estoque", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Alterou estoque", variantId);
  return { ok: true, message: "Estoque salvo.", values: { stock: result.stock === null ? "" : String(result.stock) } };
}

// ---------- marcas ----------
const BRAND_KEYS = ["name", "slug", "description", "logo", "sortOrder"];

const readBrandRaw = (fd: FormData) => ({
  name: str(fd, "name"),
  slug: str(fd, "slug"),
  description: str(fd, "description"),
  logo: str(fd, "logo"),
  sortOrder: str(fd, "sortOrder"),
  isActive: flag(fd, "isActive"),
});

export async function createBrandAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const values = snapshot(formData, BRAND_KEYS, ["isActive"]);
  const parsed = parseWith(brandSchema, readBrandRaw(formData));
  if (!parsed.ok) return { message: REVIEW, fieldErrors: parsed.fieldErrors, values };
  let result;
  try {
    result = await service.createBrand(parsed.data);
  } catch (error) {
    logFailure("cadastro de marca", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Criou marca", parsed.data.name);
  return { ok: true, message: "Marca cadastrada." };
}

const activeNote = (isActive: boolean, productCount: number, what: string) =>
  !isActive && productCount > 0 ? ` Atenção: ${productCount} produto(s) ${what} deixam de aparecer na loja enquanto estiver desativada.` : "";

export async function updateBrandAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const id = str(formData, "id");
  const values = snapshot(formData, BRAND_KEYS, ["isActive"]);
  const parsed = parseWith(brandSchema, readBrandRaw(formData));
  if (!id) return { message: "Marca inválida.", values };
  if (!parsed.ok) return { message: REVIEW, fieldErrors: parsed.fieldErrors, values };
  let result;
  try {
    result = await service.updateBrand(id, parsed.data);
  } catch (error) {
    logFailure("edição de marca", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Editou marca", parsed.data.name);
  return { ok: true, message: `Marca salva.${activeNote(parsed.data.isActive, result.productCount, "desta marca")}`, values };
}

export async function setBrandActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const id = str(formData, "id");
  const active = str(formData, "active") === "1";
  if (!id) return { message: "Marca inválida." };
  let result;
  try {
    result = await service.setBrandActive(id, active);
  } catch (error) {
    logFailure("ativação de marca", error);
    return { message: GENERIC };
  }
  if (!result.ok) return { message: result.message ?? REVIEW };
  await afterWrite(active ? "Ativou marca" : "Desativou marca", id);
  return { ok: true, message: `${active ? "Marca ativada." : "Marca desativada."}${activeNote(active, result.productCount, "desta marca")}` };
}

// ---------- categorias ----------
const CATEGORY_KEYS = ["name", "slug", "description", "icon", "sortOrder"];

const readCategoryRaw = (fd: FormData) => ({
  name: str(fd, "name"),
  slug: str(fd, "slug"),
  description: str(fd, "description"),
  icon: str(fd, "icon"),
  sortOrder: str(fd, "sortOrder"),
  isActive: flag(fd, "isActive"),
});

export async function createCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const values = snapshot(formData, CATEGORY_KEYS, ["isActive"]);
  const parsed = parseWith(categorySchema, readCategoryRaw(formData));
  if (!parsed.ok) return { message: REVIEW, fieldErrors: parsed.fieldErrors, values };
  let result;
  try {
    result = await service.createCategory(parsed.data);
  } catch (error) {
    logFailure("cadastro de categoria", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Criou categoria", parsed.data.name);
  return { ok: true, message: "Categoria cadastrada." };
}

export async function updateCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const id = str(formData, "id");
  const values = snapshot(formData, CATEGORY_KEYS, ["isActive"]);
  const parsed = parseWith(categorySchema, readCategoryRaw(formData));
  if (!id) return { message: "Categoria inválida.", values };
  if (!parsed.ok) return { message: REVIEW, fieldErrors: parsed.fieldErrors, values };
  let result;
  try {
    result = await service.updateCategory(id, parsed.data);
  } catch (error) {
    logFailure("edição de categoria", error);
    return { message: GENERIC, values };
  }
  if (!result.ok) return failed(result, values);
  await afterWrite("Editou categoria", parsed.data.name);
  return { ok: true, message: `Categoria salva.${activeNote(parsed.data.isActive, result.productCount, "desta categoria")}`, values };
}

export async function setCategoryActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const id = str(formData, "id");
  const active = str(formData, "active") === "1";
  if (!id) return { message: "Categoria inválida." };
  let result;
  try {
    result = await service.setCategoryActive(id, active);
  } catch (error) {
    logFailure("ativação de categoria", error);
    return { message: GENERIC };
  }
  if (!result.ok) return { message: result.message ?? REVIEW };
  await afterWrite(active ? "Ativou categoria" : "Desativou categoria", id);
  return { ok: true, message: `${active ? "Categoria ativada." : "Categoria desativada."}${activeNote(active, result.productCount, "desta categoria")}` };
}
