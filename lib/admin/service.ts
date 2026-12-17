import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { FieldErrors } from "@/lib/auth/schemas";
import { isLocalImage, isMediaImage } from "@/lib/admin/images";
import type { BrandInput, CategoryInput, ProductInput, VariantInput } from "@/lib/admin/schemas";

/**
 * Regras de negócio do painel (escrita no PostgreSQL). Sem APIs do Next (cookies/redirect/cache ficam em
 * lib/admin/actions.ts), para serem testáveis direto contra o banco, como lib/auth/service.ts.
 *
 * AUTORIZAÇÃO NÃO É FEITA AQUI: este módulo só é importado por lib/admin/actions.ts (que chama `requireAdmin()`
 * antes de qualquer coisa) e pelos testes. Nunca importe este módulo em componentes ou Route Handlers sem a guarda.
 *
 * Falhas ESPERADAS (validação de negócio) voltam como `{ ok: false }`; falhas de infraestrutura propagam.
 * Nenhuma operação apaga registros: desativação lógica (`isActive`).
 */
export type Failure = { ok: false; message?: string; fieldErrors?: FieldErrors };
export type Result<T extends object = object> = ({ ok: true } & T) | Failure;

const fail = (fieldErrors: FieldErrors, message?: string): Failure => ({ ok: false, fieldErrors, message });
const notFound = (what: string): Failure => ({ ok: false, message: `${what} não encontrado(a). Ele(a) pode ter sido alterado(a); atualize a página.` });

const MSG = {
  slugTaken: "Este slug já está em uso. Escolha outro.",
  skuTaken: "Este SKU já está em uso por outra variante.",
  combinationTaken: "Já existe uma variante deste produto com o mesmo tamanho e sabor.",
  defaultMustBeActive: "A variante padrão precisa estar ativa.",
  unsetDefault: "Esta é a variante padrão. Para trocá-la, marque outra variante como padrão.",
  deactivateDefault: "A variante padrão não pode ser desativada. Defina outra variante como padrão antes.",
  lastActive: "O produto está ativo e esta é a única variante ativa. Cadastre outra variante ou desative o produto antes.",
  needsActiveVariant: "Cadastre ou ative ao menos uma variante antes de ativar o produto.",
  brandMissing: "A marca selecionada não existe mais.",
  categoryMissing: "A categoria selecionada não existe mais.",
  conflict: "Já existe um registro com estes dados (slug ou SKU duplicado). Revise os campos e tente novamente.",
  gone: "Registro não encontrado. Ele pode ter sido alterado; atualize a página.",
};

type Tx = Prisma.TransactionClient;

/** Converte violações conhecidas do banco (corrida entre dois salvamentos) em mensagens claras. Outros erros propagam. */
async function guard<T extends object>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { ok: false, message: MSG.conflict };
      if (error.code === "P2025") return { ok: false, message: MSG.gone };
    }
    throw error;
  }
}

// ---------- imagens locais ----------
/** Caminhos locais (`/algo.jpg`) precisam existir em `public/`. Se a pasta `public/` não existir neste runtime, não há como conferir. */
export function missingLocalImages(images: (string | null)[]): string[] {
  const publicDir = path.resolve(process.cwd(), "public");
  if (!existsSync(publicDir)) return [];
  return images
    .filter((ref): ref is string => !!ref && isLocalImage(ref) && !isMediaImage(ref))
    .filter((ref) => {
      const file = path.resolve(publicDir, `.${ref}`);
      return !file.startsWith(publicDir + path.sep) || !existsSync(file);
    });
}
const imageErrors = (missing: string[]): FieldErrors => ({ images: missing.map((ref) => `Arquivo não encontrado em public/: ${ref}`) });

// ---------- consistência de variantes ----------
/** Garante UMA variante padrão ATIVA por produto (se houver variantes ativas). Não apaga nada. */
async function ensureDefaultVariant(tx: Tx, productId: string): Promise<void> {
  const variants = await tx.productVariant.findMany({
    where: { productId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, isActive: true, isDefault: true },
  });
  const active = variants.filter((v) => v.isActive);
  if (active.length === 0) return;
  const keep = active.find((v) => v.isDefault) ?? active[0];
  await tx.productVariant.updateMany({ where: { productId, id: { not: keep.id }, isDefault: true }, data: { isDefault: false } });
  if (!keep.isDefault) await tx.productVariant.update({ where: { id: keep.id }, data: { isDefault: true } });
}

/**
 * O catálogo público agrupa o preço por TAMANHO (lib/catalog-mappers.ts usa o preço da primeira variante de cada tamanho).
 * Para que o preço exibido seja sempre o real, todas as variantes do mesmo tamanho (incluindo "sem tamanho") compartilham
 * preço e preço promocional: ao salvar uma, as outras do grupo são alinhadas. Devolve quantas foram alteradas.
 */
async function syncSizePrice(tx: Tx, productId: string, size: string | null, price: string, salePrice: string | null, exceptId: string): Promise<number> {
  const group = await tx.productVariant.findMany({
    where: { productId, size, id: { not: exceptId } },
    select: { id: true, price: true, salePrice: true },
  });
  const differing = group.filter((v) => v.price.toFixed(2) !== price || (v.salePrice === null ? null : v.salePrice.toFixed(2)) !== salePrice);
  if (differing.length) {
    await tx.productVariant.updateMany({ where: { id: { in: differing.map((v) => v.id) } }, data: { price, salePrice } });
  }
  return differing.length;
}

async function relationErrors(tx: Tx, brandId: string, categoryId: string): Promise<Failure | null> {
  const [brand, category] = await Promise.all([
    tx.brand.findUnique({ where: { id: brandId }, select: { id: true } }),
    tx.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
  ]);
  const errors: FieldErrors = {};
  if (!brand) errors.brandId = [MSG.brandMissing];
  if (!category) errors.categoryId = [MSG.categoryMissing];
  return Object.keys(errors).length ? fail(errors) : null;
}

const nutritionData = (value: ProductInput["nutrition"]) => (value ? (value as unknown as Prisma.InputJsonValue) : Prisma.DbNull);

// ---------- produtos ----------
/** Cria o produto JUNTO com a primeira variante (ativa e padrão): um produto ativo nunca nasce sem variante. */
export async function createProduct(input: ProductInput, variant: VariantInput): Promise<Result<{ id: string; slug: string }>> {
  const missing = missingLocalImages(input.images);
  if (missing.length) return fail(imageErrors(missing));
  return guard(() =>
    getDb().$transaction(async (tx): Promise<Result<{ id: string; slug: string }>> => {
      const relations = await relationErrors(tx, input.brandId, input.categoryId);
      if (relations) return relations;
      if (await tx.product.findUnique({ where: { slug: input.slug }, select: { id: true } })) return fail({ slug: [MSG.slugTaken] });
      if (await tx.productVariant.findUnique({ where: { sku: variant.sku }, select: { id: true } })) return fail({ v_sku: [MSG.skuTaken] });
      // Novo produto vai para o FIM da ordem do catálogo (a relevância e as vitrines dependem de `sortOrder`).
      const sortOrder = input.sortOrder ?? ((await tx.product.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
      const created = await tx.product.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
          brandId: input.brandId,
          categoryId: input.categoryId,
          images: input.images,
          goals: input.goals,
          tags: input.tags,
          weight: input.weight,
          nutrition: nutritionData(input.nutrition),
          ingredients: input.ingredients,
          usage: input.usage,
          bestSeller: input.bestSeller,
          isActive: input.isActive,
          isDemo: input.isDemo,
          sortOrder,
          variants: {
            create: {
              sku: variant.sku,
              size: variant.size,
              flavor: variant.flavor,
              price: variant.price,
              salePrice: variant.salePrice,
              stock: variant.stock,
              isDefault: true,
              isActive: true,
              sortOrder: 0,
            },
          },
        },
        select: { id: true, slug: true },
      });
      return { ok: true, id: created.id, slug: created.slug };
    }),
  );
}

export async function updateProduct(id: string, input: ProductInput): Promise<Result<{ id: string; slug: string }>> {
  const missing = missingLocalImages(input.images);
  if (missing.length) return fail(imageErrors(missing));
  return guard(() =>
    getDb().$transaction(async (tx): Promise<Result<{ id: string; slug: string }>> => {
      const current = await tx.product.findUnique({ where: { id }, select: { id: true, isActive: true } });
      if (!current) return notFound("Produto");
      const relations = await relationErrors(tx, input.brandId, input.categoryId);
      if (relations) return relations;
      if (await tx.product.findFirst({ where: { slug: input.slug, id: { not: id } }, select: { id: true } })) return fail({ slug: [MSG.slugTaken] });
      if (input.isActive && !current.isActive && (await tx.productVariant.count({ where: { productId: id, isActive: true } })) === 0) {
        return fail({ isActive: [MSG.needsActiveVariant] });
      }
      const updated = await tx.product.update({
        where: { id },
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
          brandId: input.brandId,
          categoryId: input.categoryId,
          images: input.images,
          goals: input.goals,
          tags: input.tags,
          weight: input.weight,
          nutrition: nutritionData(input.nutrition),
          ingredients: input.ingredients,
          usage: input.usage,
          bestSeller: input.bestSeller,
          isActive: input.isActive,
          isDemo: input.isDemo,
          ...(input.sortOrder === null ? {} : { sortOrder: input.sortOrder }),
        },
        select: { id: true, slug: true },
      });
      await ensureDefaultVariant(tx, id);
      return { ok: true, id: updated.id, slug: updated.slug };
    }),
  );
}

/** Ativar/desativar produto (desativação lógica: some da loja, mas continua no banco, em carrinhos e favoritos). */
export async function setProductActive(id: string, active: boolean): Promise<Result<{ id: string; isActive: boolean }>> {
  return guard(() =>
    getDb().$transaction(async (tx): Promise<Result<{ id: string; isActive: boolean }>> => {
      const current = await tx.product.findUnique({ where: { id }, select: { id: true, isActive: true } });
      if (!current) return notFound("Produto");
      if (active && !current.isActive) {
        if ((await tx.productVariant.count({ where: { productId: id, isActive: true } })) === 0) return { ok: false, message: MSG.needsActiveVariant };
      }
      await tx.product.update({ where: { id }, data: { isActive: active } });
      if (active) await ensureDefaultVariant(tx, id);
      return { ok: true, id, isActive: active };
    }),
  );
}

// ---------- variantes ----------
export async function createVariant(productId: string, input: VariantInput): Promise<Result<{ id: string; groupUpdated: number }>> {
  return guard(() =>
    getDb().$transaction(async (tx): Promise<Result<{ id: string; groupUpdated: number }>> => {
      const product = await tx.product.findUnique({ where: { id: productId }, select: { id: true } });
      if (!product) return notFound("Produto");
      if (input.isDefault && !input.isActive) return fail({ isDefault: [MSG.defaultMustBeActive] });
      if (await tx.productVariant.findUnique({ where: { sku: input.sku }, select: { id: true } })) return fail({ sku: [MSG.skuTaken] });
      // Postgres trata NULL como distinto em índices únicos: a combinação (produto, tamanho, sabor) é conferida aqui.
      if (await tx.productVariant.findFirst({ where: { productId, size: input.size, flavor: input.flavor }, select: { id: true } })) {
        return fail({ size: [MSG.combinationTaken] });
      }
      const sortOrder = ((await tx.productVariant.aggregate({ where: { productId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
      const created = await tx.productVariant.create({
        data: {
          productId,
          sku: input.sku,
          size: input.size,
          flavor: input.flavor,
          price: input.price,
          salePrice: input.salePrice,
          stock: input.stock,
          isDefault: input.isDefault,
          isActive: input.isActive,
          sortOrder,
        },
        select: { id: true },
      });
      if (input.isDefault) await tx.productVariant.updateMany({ where: { productId, id: { not: created.id }, isDefault: true }, data: { isDefault: false } });
      const groupUpdated = await syncSizePrice(tx, productId, input.size, input.price, input.salePrice, created.id);
      await ensureDefaultVariant(tx, productId);
      return { ok: true, id: created.id, groupUpdated };
    }),
  );
}

export async function updateVariant(variantId: string, input: VariantInput): Promise<Result<{ id: string; productId: string; groupUpdated: number }>> {
  return guard(() =>
    getDb().$transaction(async (tx): Promise<Result<{ id: string; productId: string; groupUpdated: number }>> => {
      const current = await tx.productVariant.findUnique({
        where: { id: variantId },
        select: { id: true, productId: true, isDefault: true, isActive: true, product: { select: { isActive: true } } },
      });
      if (!current) return notFound("Variante");
      const { productId } = current;
      if (current.isActive && current.isDefault && !input.isActive) return fail({ isActive: [MSG.deactivateDefault] });
      if (input.isDefault && !input.isActive) return fail({ isDefault: [MSG.defaultMustBeActive] });
      if (current.isActive && current.isDefault && !input.isDefault) return fail({ isDefault: [MSG.unsetDefault] });
      if (current.isActive && !input.isActive && current.product.isActive) {
        const others = await tx.productVariant.count({ where: { productId, isActive: true, id: { not: variantId } } });
        if (others === 0) return fail({ isActive: [MSG.lastActive] });
      }
      if (await tx.productVariant.findFirst({ where: { sku: input.sku, id: { not: variantId } }, select: { id: true } })) return fail({ sku: [MSG.skuTaken] });
      if (await tx.productVariant.findFirst({ where: { productId, size: input.size, flavor: input.flavor, id: { not: variantId } }, select: { id: true } })) {
        return fail({ size: [MSG.combinationTaken] });
      }
      await tx.productVariant.update({
        where: { id: variantId },
        data: {
          sku: input.sku,
          size: input.size,
          flavor: input.flavor,
          price: input.price,
          salePrice: input.salePrice,
          stock: input.stock,
          isDefault: input.isDefault,
          isActive: input.isActive,
        },
      });
      if (input.isDefault) await tx.productVariant.updateMany({ where: { productId, id: { not: variantId }, isDefault: true }, data: { isDefault: false } });
      const groupUpdated = await syncSizePrice(tx, productId, input.size, input.price, input.salePrice, variantId);
      await ensureDefaultVariant(tx, productId);
      return { ok: true, id: variantId, productId, groupUpdated };
    }),
  );
}

/** Atualiza só o estoque. `null` = "não informado" (diferente de 0). Nunca negativo (o schema e o CHECK do banco garantem). */
export async function updateVariantStock(variantId: string, stock: number | null): Promise<Result<{ id: string; stock: number | null }>> {
  if (stock !== null && (!Number.isInteger(stock) || stock < 0)) return fail({ stock: ["O estoque deve ser um número inteiro maior ou igual a zero."] });
  return guard<{ id: string; stock: number | null }>(async () => {
    const updated = await getDb().productVariant.update({ where: { id: variantId }, data: { stock }, select: { id: true, stock: true } });
    return { ok: true, id: updated.id, stock: updated.stock };
  });
}

// ---------- marcas ----------
export async function createBrand(input: BrandInput): Promise<Result<{ id: string }>> {
  const missing = missingLocalImages([input.logo]);
  if (missing.length) return fail({ logo: [`Arquivo não encontrado em public/: ${missing[0]}`] });
  return guard<{ id: string }>(async () => {
    const db = getDb();
    if (await db.brand.findUnique({ where: { slug: input.slug }, select: { id: true } })) return fail({ slug: [MSG.slugTaken] });
    const sortOrder = input.sortOrder ?? ((await db.brand.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
    const created = await db.brand.create({
      data: { name: input.name, slug: input.slug, description: input.description, logo: input.logo, isActive: input.isActive, sortOrder },
      select: { id: true },
    });
    return { ok: true, id: created.id };
  });
}

/** `productCount` = produtos vinculados (para avisar que desativar a marca os oculta da loja). */
export async function updateBrand(id: string, input: BrandInput): Promise<Result<{ id: string; productCount: number }>> {
  const missing = missingLocalImages([input.logo]);
  if (missing.length) return fail({ logo: [`Arquivo não encontrado em public/: ${missing[0]}`] });
  return guard<{ id: string; productCount: number }>(async () => {
    const db = getDb();
    if (!(await db.brand.findUnique({ where: { id }, select: { id: true } }))) return notFound("Marca");
    if (await db.brand.findFirst({ where: { slug: input.slug, id: { not: id } }, select: { id: true } })) return fail({ slug: [MSG.slugTaken] });
    await db.brand.update({
      where: { id },
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description,
        logo: input.logo,
        isActive: input.isActive,
        ...(input.sortOrder === null ? {} : { sortOrder: input.sortOrder }),
      },
    });
    return { ok: true, id, productCount: await db.product.count({ where: { brandId: id } }) };
  });
}

export async function setBrandActive(id: string, active: boolean): Promise<Result<{ id: string; isActive: boolean; productCount: number }>> {
  return guard<{ id: string; isActive: boolean; productCount: number }>(async () => {
    const db = getDb();
    await db.brand.update({ where: { id }, data: { isActive: active } });
    return { ok: true, id, isActive: active, productCount: await db.product.count({ where: { brandId: id } }) };
  });
}

// ---------- categorias ----------
export async function createCategory(input: CategoryInput): Promise<Result<{ id: string }>> {
  return guard<{ id: string }>(async () => {
    const db = getDb();
    if (await db.category.findUnique({ where: { slug: input.slug }, select: { id: true } })) return fail({ slug: [MSG.slugTaken] });
    const sortOrder = input.sortOrder ?? ((await db.category.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1;
    const created = await db.category.create({
      data: { name: input.name, slug: input.slug, description: input.description, icon: input.icon, isActive: input.isActive, sortOrder },
      select: { id: true },
    });
    return { ok: true, id: created.id };
  });
}

export async function updateCategory(id: string, input: CategoryInput): Promise<Result<{ id: string; productCount: number }>> {
  return guard<{ id: string; productCount: number }>(async () => {
    const db = getDb();
    if (!(await db.category.findUnique({ where: { id }, select: { id: true } }))) return notFound("Categoria");
    if (await db.category.findFirst({ where: { slug: input.slug, id: { not: id } }, select: { id: true } })) return fail({ slug: [MSG.slugTaken] });
    await db.category.update({
      where: { id },
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description,
        icon: input.icon,
        isActive: input.isActive,
        ...(input.sortOrder === null ? {} : { sortOrder: input.sortOrder }),
      },
    });
    return { ok: true, id, productCount: await db.product.count({ where: { categoryId: id } }) };
  });
}

export async function setCategoryActive(id: string, active: boolean): Promise<Result<{ id: string; isActive: boolean; productCount: number }>> {
  return guard<{ id: string; isActive: boolean; productCount: number }>(async () => {
    const db = getDb();
    await db.category.update({ where: { id }, data: { isActive: active } });
    return { ok: true, id, isActive: active, productCount: await db.product.count({ where: { categoryId: id } }) };
  });
}
