/**
 * Integração do catálogo com o PostgreSQL real (sem Next). Rodar:
 *   NODE_OPTIONS=--conditions=react-server npx tsx tests/catalog-integration.ts
 * Compara com tests/fixtures/baseline-catalog.json (gerado pela implementação antiga, a partir de data/).
 *
 * ATENÇÃO: esta suíte valida o catálogo SEMENTE (26 produtos demonstrativos): roda só num banco de DESENVOLVIMENTO local populado
 * com o seed e SEM produtos cadastrados pelo painel (as contagens esperadas são exatas). Não rode junto com `test:admin`.
 * Ela não cria nem apaga registros, mas ALTERA temporariamente p25, p20, p01 e a marca dark-lab: cada trecho captura o estado
 * ORIGINAL antes e o restaura exatamente (não presume "ativo"/"sem nutrição"). Recusa rodar fora de um PostgreSQL local.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as q from "../lib/catalog-queries";
import { getDb } from "../lib/db";
import { CatalogDataError, CatalogUnavailableError } from "../lib/catalog-errors";
import { assertLocalTestDatabase } from "./helpers/safe-test-db";

assertLocalTestDatabase("test:db"); // encerra (exit 2) se o banco não for local de desenvolvimento

const baseline = JSON.parse(readFileSync("tests/fixtures/baseline-catalog.json", "utf8"));
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)); // normaliza undefined/ordem de chaves
let pass = 0, fail = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  try { await fn(); pass++; console.log("PASS", name); }
  catch (e) { fail++; console.log("FAIL", name, "\n     ", String((e as Error).message).split("\n").slice(0, 6).join("\n      ")); }
}
const resetClient = async () => {
  const g = globalThis as unknown as { __lojaPrisma?: { $disconnect(): Promise<void> } };
  await g.__lojaPrisma?.$disconnect().catch(() => {});
  delete g.__lojaPrisma;
};

(async () => {
  // ---- equivalência com o baseline ----
  await test("marcas == baseline (ordem inclusa)", async () => assert.deepEqual(json(await q.queryBrands()), baseline.brands));
  await test("categorias == baseline (ordem inclusa)", async () => assert.deepEqual(json(await q.queryCategories()), baseline.categories));
  await test("objetivos == baseline", async () => assert.deepEqual(json(await q.queryGoals()), baseline.goals));

  const products = await q.queryProducts();
  await test("26 produtos, IDs p01..p26 preservados e na ordem", () => {
    assert.deepEqual(products.map((p) => p.id), Array.from({ length: 26 }, (_, i) => `p${String(i + 1).padStart(2, "0")}`));
  });
  for (const expected of baseline.products) {
    await test(`produto ${expected.id} (${expected.slug}) == baseline`, () => {
      assert.deepEqual(json(products.find((p) => p.id === expected.id)), expected);
    });
  }
  await test("getProductBySlug == baseline para todos os slugs", async () => {
    for (const expected of baseline.products) assert.deepEqual(json(await q.queryProductBySlug(expected.slug)), expected);
  });
  await test("relacionados (limit 4) == baseline para os 26 produtos", async () => {
    for (const p of baseline.products) {
      const ids = (await q.queryRelatedProducts(p.id, p.brandSlug, p.categorySlug, 4)).map((r) => r.id);
      assert.deepEqual(ids, baseline.related[p.id], `relacionados de ${p.id}`);
    }
  });

  // ---- integridade dos dados ----
  await test("sem estoque/nota/nutrição/ingredientes/uso/parcelamento inventados", () => {
    for (const p of products) {
      assert.equal(p.stock, null, p.id); assert.equal(p.rating, null, p.id); assert.equal(p.nutrition, null, p.id);
      assert.equal(p.ingredients, null, p.id); assert.equal(p.usage, null, p.id); assert.equal(p.installments, null, p.id);
    }
  });
  await test("preços válidos (número finito > 0; promo < original)", () => {
    for (const p of products) {
      assert.ok(Number.isFinite(p.price) && p.price > 0, p.id);
      if (p.salePrice !== undefined) assert.ok(p.salePrice < p.price, p.id);
      for (const s of p.sizes) assert.ok(s.price > 0 && (s.salePrice === undefined || s.salePrice < s.price), `${p.id} ${s.label}`);
    }
  });
  await test("slugs únicos e marca/categoria sempre resolvidas", () => {
    assert.equal(new Set(products.map((p) => p.slug)).size, products.length);
    for (const p of products) { assert.equal(p.brand.slug, p.brandSlug); assert.equal(p.category.slug, p.categorySlug); }
  });
  await test("inexistentes -> undefined (não erro)", async () => {
    assert.equal(await q.queryProductBySlug("nao-existe"), undefined);
    assert.equal(await q.queryBrand("nao-existe"), undefined);
    assert.equal(await q.queryCategory("nao-existe"), undefined);
  });
  await test("manifesto de slugs completo", async () => {
    const m = await q.querySlugManifest();
    assert.equal(m.products.length, 26); assert.equal(m.categories.length, 7); assert.equal(m.brands.length, 6);
  });

  // ---- registros inativos e dados incompletos (tudo restaurado no final) ----
  const db = getDb();
  await test("produto inativo some do catálogo e vira undefined", async () => {
    const original = (await db.product.findUniqueOrThrow({ where: { id: "p25" }, select: { isActive: true } })).isActive;
    await db.product.update({ where: { id: "p25" }, data: { isActive: false } });
    try {
      assert.equal((await q.queryProducts()).length, 25);
      assert.equal(await q.queryProductBySlug("pasta-de-amendoim-growth-supplements"), undefined);
    } finally { await db.product.update({ where: { id: "p25" }, data: { isActive: original } }); }
  });
  await test("marca inativa esconde seus produtos", async () => {
    const original = (await db.brand.findUniqueOrThrow({ where: { slug: "dark-lab" }, select: { isActive: true } })).isActive;
    await db.brand.update({ where: { slug: "dark-lab" }, data: { isActive: false } });
    try {
      const list = await q.queryProducts();
      assert.ok(list.every((p) => p.brandSlug !== "dark-lab") && list.length === 23);
      assert.equal(await q.queryBrand("dark-lab"), undefined);
    } finally { await db.brand.update({ where: { slug: "dark-lab" }, data: { isActive: original } }); }
  });
  await test("produto sem variações: lista ignora (com aviso); detalhe lança CatalogDataError (não 404)", async () => {
    const original = await db.productVariant.findMany({ where: { productId: "p20" }, select: { id: true, isActive: true } });
    await db.productVariant.updateMany({ where: { productId: "p20" }, data: { isActive: false } });
    try {
      assert.equal((await q.queryProducts()).length, 25);
      await assert.rejects(() => q.queryProductBySlug("coqueteleira-600-ml-integralmedica"), CatalogDataError);
    } finally { for (const v of original) await db.productVariant.update({ where: { id: v.id }, data: { isActive: v.isActive } }); }
  });
  await test("nutrição em formato inválido -> CatalogDataError", async () => {
    // Restaura o JSON ORIGINAL (ou NULL, se não havia), em vez de presumir que p01 não tem nutrição.
    const original = (await db.$queryRawUnsafe<{ nutrition: unknown }[]>(`SELECT nutrition FROM products WHERE id = 'p01'`))[0]?.nutrition ?? null;
    await db.$executeRawUnsafe(`UPDATE products SET nutrition = '{"lixo": true}'::jsonb WHERE id = 'p01'`);
    try { await assert.rejects(() => q.queryProductBySlug("whey-protein-concentrado-growth-supplements"), CatalogDataError); }
    finally { await db.$executeRawUnsafe(`UPDATE products SET nutrition = $1::jsonb WHERE id = 'p01'`, original === null ? null : JSON.stringify(original)); }
  });
  await test("restauração: catálogo volta ao baseline", async () => assert.deepEqual(json(await q.queryProducts()), baseline.products));

  // ---- indisponibilidade ----
  const original = process.env.DATABASE_URL;
  await test("sem DATABASE_URL -> CatalogUnavailableError (e não ao importar)", async () => {
    await resetClient(); delete process.env.DATABASE_URL;
    try { await assert.rejects(() => q.queryBrands(), CatalogUnavailableError); } finally { process.env.DATABASE_URL = original; await resetClient(); }
  });
  await test("banco inalcançável -> CatalogUnavailableError sem vazar host/senha", async () => {
    await resetClient(); process.env.DATABASE_URL = "postgresql://usuario_x:SENHA_SECRETA@127.0.0.1:1/loja";
    const logs: string[] = []; const orig = console.error; console.error = (...a) => { logs.push(a.join(" ")); };
    try {
      const err = await q.queryProducts().then(() => null, (e) => e);
      assert.ok(err instanceof CatalogUnavailableError, `recebeu ${err?.constructor?.name}`);
      const everything = String(err.message) + logs.join("\n");
      assert.ok(!/SENHA_SECRETA|usuario_x|127\.0\.0\.1/.test(everything), "vazou credencial/host: " + everything);
      assert.ok(logs.length >= 1, "deveria registrar diagnóstico");
      assert.equal((err as Error).cause, undefined, "não deve carregar `cause` (o Next a imprime e vaza host/porta)");
    } finally { console.error = orig; process.env.DATABASE_URL = original; await resetClient(); }
  });

  await resetClient();
  console.log(`\n${pass} passaram, ${fail} falharam`);
  process.exit(fail ? 1 : 0);
})();
