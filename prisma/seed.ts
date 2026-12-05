/**
 * Seed NÃO DESTRUTIVO e idempotente: só CRIA o que ainda não existe e nunca altera o que já está no banco.
 *  - Marca/categoria (chave: slug): criada se não existir; se existir, fica exatamente como está.
 *  - Produto (chave: Product.id; "pNN" preservados para não invalidar carrinhos/favoritos): criado com suas variantes
 *    (SKUs DEMO-…) só se o id não existir. Produto que já existe NÃO é tocado: nem dados, nem imagens, nem preços,
 *    nem estoque, nem variantes (as criadas pelo painel permanecem; nenhuma variante é apagada).
 *  - Se o slug de um produto demonstrativo já estiver em uso por outro produto, ele é pulado (com aviso).
 * Todos os produtos criados entram com isDemo = true.
 * Não roda sozinho: nem em migrações nem no build. Em produção exige ALLOW_DEMO_SEED=1 (dados fictícios!).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import { brands } from "../data/brands";
import { categories } from "../data/categories";
import { productRecords } from "../data/products";
import { slugify } from "../lib/format";

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Defina DIRECT_URL (ou DATABASE_URL) no .env antes de rodar o seed.");

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "1") {
  throw new Error("Seed demonstrativo bloqueado em produção (NODE_ENV=production). Defina ALLOW_DEMO_SEED=1 somente se tiver certeza.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const money = (n: number) => n.toFixed(2);

async function main() {
  const summary = await prisma.$transaction(
    async (tx) => {
      const brandIds = new Map<string, string>();
      let brandsCreated = 0;
      for (const [i, b] of brands.entries()) {
        const existing = await tx.brand.findUnique({ where: { slug: b.slug }, select: { id: true } });
        if (existing) {
          brandIds.set(b.slug, existing.id);
          continue;
        }
        const row = await tx.brand.create({ data: { name: b.name, slug: b.slug, sortOrder: i }, select: { id: true } });
        brandIds.set(b.slug, row.id);
        brandsCreated++;
      }

      const categoryIds = new Map<string, string>();
      let categoriesCreated = 0;
      for (const [i, c] of categories.entries()) {
        const existing = await tx.category.findUnique({ where: { slug: c.slug }, select: { id: true } });
        if (existing) {
          categoryIds.set(c.slug, existing.id);
          continue;
        }
        const row = await tx.category.create({ data: { name: c.name, slug: c.slug, description: c.description, icon: c.icon, sortOrder: i }, select: { id: true } });
        categoryIds.set(c.slug, row.id);
        categoriesCreated++;
      }

      let productsCreated = 0;
      let variantsCreated = 0;
      const skipped: string[] = [];
      for (const [index, p] of productRecords.entries()) {
        const brandId = brandIds.get(p.brandSlug);
        const categoryId = categoryIds.get(p.categorySlug);
        if (!brandId || !categoryId) {
          throw new Error(`Produto ${p.id}: marca "${p.brandSlug}" ou categoria "${p.categorySlug}" inexistente.`);
        }

        // Já existe (demonstrativo ou editado pelo painel): não toca em NADA.
        if (await tx.product.findUnique({ where: { id: p.id }, select: { id: true } })) {
          skipped.push(`${p.id} (já existe)`);
          continue;
        }
        if (await tx.product.findUnique({ where: { slug: p.slug }, select: { id: true } })) {
          skipped.push(`${p.id} (slug "${p.slug}" em uso por outro produto)`);
          continue;
        }

        // Tamanhos x sabores -> variações. Sem opções: uma variação padrão.
        const sizes = p.sizes.length ? p.sizes : [null];
        const flavors = p.flavors.length ? p.flavors : [null];
        const variants: Prisma.ProductVariantCreateWithoutProductInput[] = [];
        let order = 0;
        let defaultAssigned = false;
        for (const size of sizes) {
          for (const flavor of flavors) {
            const sku = `DEMO-${p.id}-${size ? slugify(size.label) : "unico"}-${flavor ? slugify(flavor) : "unico"}`;
            const price = size ? size.price : p.price;
            const salePrice = size ? size.salePrice : p.salePrice;
            // Padrão = primeira variação cujo preço coincide com o preço-base do produto (data/ já o define assim).
            const isDefault = !defaultAssigned && price === p.price && salePrice === p.salePrice;
            if (isDefault) defaultAssigned = true;
            // stock fica de fora de propósito: null = sem informação real.
            variants.push({
              sku,
              size: size?.label ?? null,
              flavor,
              price: money(price),
              salePrice: salePrice === undefined ? null : money(salePrice),
              isDefault,
              sortOrder: order++,
            });
          }
        }
        if (!defaultAssigned) throw new Error(`Produto ${p.id}: nenhuma variação coincide com o preço-base; defina a padrão explicitamente.`);

        await tx.product.create({
          data: {
            id: p.id,
            name: p.name,
            slug: p.slug,
            description: p.description,
            brandId,
            categoryId,
            images: p.images,
            goals: p.goals,
            tags: p.tags,
            weight: p.weight ?? null,
            // Json do Prisma exige tipo JSON puro; NutritionInfo é serializável, então a conversão é segura.
            nutrition: p.nutrition ? (p.nutrition as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
            ingredients: p.ingredients,
            usage: p.usage,
            ratingAverage: p.rating ? money(p.rating.average) : null,
            ratingCount: p.rating ? p.rating.count : null,
            bestSeller: p.bestSeller,
            isDemo: true,
            sortOrder: index,
            variants: { create: variants },
          },
        });
        productsCreated++;
        variantsCreated += variants.length;
      }
      return { brandsCreated, categoriesCreated, productsCreated, variantsCreated, skipped };
    },
    { timeout: 60_000 },
  );
  console.log("Seed concluído (somente criação; nada existente foi alterado):", summary);
}

main()
  .catch((e) => {
    console.error("Falha no seed (nada foi gravado):", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
