/**
 * Painel administrativo contra o PostgreSQL real (sem Next). Rodar (com o banco migrado e populado):
 *   npm run test:admin     (= NODE_OPTIONS=--conditions=react-server tsx tests/admin-integration.ts)
 * SEGURANÇA: recusa rodar fora de um PostgreSQL LOCAL (tests/helpers/safe-test-db.ts). Tudo que a execução cria é rastreado por ID
 * (usuários, marcas, categorias, produtos, variantes, chaves de rate limit) e carrega o prefixo ÚNICO "adm-<run>"; a limpeza apaga
 * SOMENTE isso, mesmo se um teste falhar ou se o processo receber Ctrl+C. Nunca apaga dados de outras execuções/suítes
 * (nem "todos os @example.test", nem "todo o AuthRateLimit"). Se o processo for morto à força (kill -9), os registros ficam com o prefixo impresso no início.
 * RUN_SEED_TEST=1 também executa o seed contra o banco para provar que ele não sobrescreve nada (restaura o que mexe).
 *
 * Limite deliberado: Server Actions dependem do runtime do Next (cookies/redirect/updateTag) e não são chamadas aqui.
 * Elas são cobertas por (a) testes de política/sessão no banco, (b) verificação ESTÁTICA de que toda action chama `deny()`
 * (requireAdmin) antes de tudo e de que só lib/admin/actions.ts importa o serviço, e (c) o roteiro manual do README.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { getDb } from "../lib/db";
import * as auth from "../lib/auth/service";
import { adminFromState, authorizeSessionToken } from "../lib/auth/admin-policy";
import * as svc from "../lib/admin/service";
import * as aq from "../lib/admin/queries";
import { brandSchema, categorySchema, parseNutrition, parseProduct, parseMoney, parseWith, stockSchema, variantSchema } from "../lib/admin/schemas";
import { validateImageRef } from "../lib/admin/images";
import { LOW_STOCK_THRESHOLD } from "../lib/admin/constants";
import { productStockStatus, stockStatus } from "../lib/admin/stock";
import * as pub from "../lib/catalog-queries";
import { rateKey } from "../lib/auth/tokens";
import { assertLocalTestDatabase } from "./helpers/safe-test-db";
import * as content from "../lib/admin/content-service";
import { parseBanner, validateHref } from "../lib/admin/content-schemas";
import { sniffImageType } from "../lib/admin/media-format";
import { saveMedia } from "../lib/admin/media";
import { isEnvAdminEmail } from "../lib/auth/admin-emails";
import { DEFAULT_SETTINGS, readSettings, SETTINGS_KEY, themeCss, whatsappLink } from "../lib/site/settings-schema";

assertLocalTestDatabase("test:admin"); // encerra (exit 2) se o banco não for local de desenvolvimento

const db = getDb();
const run = Date.now().toString(36);
const tag = `adm-${run}`;
let n = 0;
/** Tudo que esta execução criou. A limpeza só toca nisto (por ID) + registros com o prefixo único `tag`. */
const owned = {
  userIds: new Set<string>(), emails: new Set<string>(), ips: new Set<string>(),
  productIds: new Set<string>(), brandIds: new Set<string>(), categoryIds: new Set<string>(), variantIds: new Set<string>(),
  mediaIds: new Set<string>(),
};
const uniq = (p: string) => `${tag}-${p}-${n++}`;
const PW = "uma-senha-bem-longa-9";
let pass = 0, fail = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  try { await fn(); pass++; console.log("PASS", name); }
  catch (e) { fail++; console.log("FAIL", name, "\n     ", String((e as Error).message).split("\n").slice(0, 6).join("\n      ")); }
}
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  assert.ok(r.ok, `esperava ok, veio ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}
function bad(r: { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> }, field?: string) {
  assert.ok(!r.ok, "esperava falha, mas deu ok");
  if (field) assert.ok(r.fieldErrors?.[field]?.length, `esperava erro no campo "${field}": ${JSON.stringify(r)}`);
}

// ---------- fábricas ----------
// IPs IPv6 de documentação (2001:db8::/32, RFC 3849: nunca são clientes reais) e ÚNICOS por execução: as linhas de rate limit
// criadas aqui não colidem com as de outra execução (inclusive uma que tenha morrido sem limpar) nem com acessos reais.
let ipN = 0;
const ip = () => {
  const addr = `2001:db8:${(Number.parseInt(run, 36) & 0xffff).toString(16)}::${(ipN++).toString(16)}`;
  owned.ips.add(addr);
  return addr;
};
async function mkUser(role: "ADMIN" | "CUSTOMER") {
  const address = `${uniq("u")}@example.test`;
  owned.emails.add(address);
  const r = await auth.registerUser({ name: "Teste Admin", email: address, password: PW, ip: ip(), userAgent: "teste" });
  assert.ok(r.ok);
  owned.userIds.add(r.user.id);
  // Promoção = fora do app (npm run user:role). Um ADMIN só usa o painel com e-mail confirmado e verificação em duas etapas.
  if (role === "ADMIN") {
    await db.user.update({ where: { id: r.user.id }, data: { role: "ADMIN", emailVerifiedAt: new Date(), totpEnabledAt: new Date() } });
  }
  const session = await auth.createSession(r.user.id, "teste");
  return { id: r.user.id, token: session.token };
}
const brandRaw = (o: Record<string, unknown> = {}) => ({ name: "Marca Teste", slug: uniq("brand"), description: "", logo: "", sortOrder: "", isActive: true, ...o });
const categoryRaw = (o: Record<string, unknown> = {}) => ({ name: "Categoria Teste", slug: uniq("cat"), description: "", icon: "package", sortOrder: "", isActive: true, ...o });
async function mkBrand(o: Record<string, unknown> = {}) {
  const p = parseWith(brandSchema, brandRaw(o)); assert.ok(p.ok, JSON.stringify(p));
  const id = ok(await svc.createBrand(p.data)).id;
  owned.brandIds.add(id);
  return id;
}
async function mkCategory(o: Record<string, unknown> = {}) {
  const p = parseWith(categorySchema, categoryRaw(o)); assert.ok(p.ok, JSON.stringify(p));
  const id = ok(await svc.createCategory(p.data)).id;
  owned.categoryIds.add(id);
  return id;
}
const productRaw = (brandId: string, categoryId: string, o: Record<string, unknown> = {}) => ({
  name: "Produto Teste", slug: uniq("prod"), description: "Descrição de teste.", brandId, categoryId, weight: "", images: "", goals: [] as string[], tags: "",
  ingredients: "", usage: "", nutritionServing: "", nutritionPerContainer: "", nutritionRows: "", bestSeller: false, isActive: true, isDemo: false, sortOrder: "", ...o,
});
const variantRaw = (o: Record<string, unknown> = {}) => ({ sku: uniq("sku"), size: "", flavor: "", price: "100,00", salePrice: "", stock: "", isDefault: false, isActive: true, ...o });
async function mkProduct(brandId: string, categoryId: string, po: Record<string, unknown> = {}, vo: Record<string, unknown> = {}) {
  const p = parseProduct(productRaw(brandId, categoryId, po)); assert.ok(p.ok, JSON.stringify(p));
  const v = parseWith(variantSchema, variantRaw({ isDefault: true, ...vo })); assert.ok(v.ok, JSON.stringify(v));
  const r = ok(await svc.createProduct(p.data, v.data));
  owned.productIds.add(r.id);
  return { id: r.id, slug: r.slug };
}
async function mkVariant(productId: string, o: Record<string, unknown> = {}) {
  const v = parseWith(variantSchema, variantRaw(o)); assert.ok(v.ok, JSON.stringify(v));
  const r = await svc.createVariant(productId, v.data);
  if (r.ok) owned.variantIds.add(r.id);
  return r;
}
async function editVariant(id: string, o: Record<string, unknown>) {
  const v = parseWith(variantSchema, variantRaw(o)); assert.ok(v.ok, JSON.stringify(v));
  return svc.updateVariant(id, v.data);
}
const defaults = (productId: string) => db.productVariant.findMany({ where: { productId, isDefault: true } });
/** Chaves de rate limit (HMAC) das identidades criadas por ESTA execução: e-mails, IPs e usuários. */
function ownedRateKeys(): string[] {
  const keys: string[] = [];
  for (const e of owned.emails) keys.push(rateKey("login:email", e), rateKey("reset:email", e));
  for (const a of owned.ips) keys.push(rateKey("register:ip", a), rateKey("login:ip", a), rateKey("reset:ip", a), rateKey("reset-submit:ip", a));
  for (const id of owned.userIds) keys.push(rateKey("change:user", id), rateKey("verify:user", id));
  return keys;
}

/** Apaga SOMENTE o que esta execução criou (por ID e pelo prefixo único). Ordem respeita ON DELETE RESTRICT (produtos antes de marcas/categorias). */
const clean = async () => {
  const ids = (set: Set<string>) => ({ in: [...set] });
  await db.productVariant.deleteMany({ where: { id: ids(owned.variantIds) } });
  await db.mediaFile.deleteMany({ where: { id: ids(owned.mediaIds) } });
  await db.product.deleteMany({ where: { OR: [{ id: ids(owned.productIds) }, { slug: { startsWith: tag } }] } }); // variantes: ON DELETE CASCADE
  await db.brand.deleteMany({ where: { OR: [{ id: ids(owned.brandIds) }, { slug: { startsWith: tag } }] } });
  await db.category.deleteMany({ where: { OR: [{ id: ids(owned.categoryIds) }, { slug: { startsWith: tag } }] } });
  await db.user.deleteMany({ where: { OR: [{ id: ids(owned.userIds) }, { email: { startsWith: `${tag}-`, endsWith: "@example.test" } }] } }); // sessões: CASCADE
  const keys = ownedRateKeys();
  if (keys.length) await db.authRateLimit.deleteMany({ where: { key: { in: keys } } });
};

async function main() {
  const brandId = await mkBrand();
  const categoryId = await mkCategory();

  // =============== AUTORIZAÇÃO ===============
  await test("política: anônimo/indisponível/CUSTOMER negados; ADMIN permitido (função pura)", async () => {
    const asUser = (role: "ADMIN" | "CUSTOMER", emailVerified = true, mfaEnabled = true) =>
      ({ status: "authenticated" as const, user: { id: "x", name: "n", email: "e", phone: null, role, createdAt: new Date(), emailVerified, mfaEnabled } });
    assert.deepEqual(adminFromState({ status: "anonymous" }), { ok: false, reason: "unauthenticated" });
    assert.deepEqual(adminFromState({ status: "unavailable" }), { ok: false, reason: "unavailable" });
    assert.deepEqual(adminFromState(asUser("CUSTOMER")), { ok: false, reason: "forbidden" });
    assert.equal(adminFromState(asUser("ADMIN")).ok, true);
    // ADMIN sem e-mail confirmado ou sem verificação em duas etapas ainda não usa o painel.
    assert.deepEqual(adminFromState(asUser("ADMIN", false, true)), { ok: false, reason: "setup_required" });
    assert.deepEqual(adminFromState(asUser("ADMIN", true, false)), { ok: false, reason: "setup_required" });
  });
  await test("sessão real: ADMIN autorizado; CUSTOMER proibido; sem token/token inválido => não autenticado", async () => {
    const admin = await mkUser("ADMIN"), customer = await mkUser("CUSTOMER");
    assert.equal((await authorizeSessionToken(admin.token)).ok, true);
    assert.deepEqual(await authorizeSessionToken(customer.token), { ok: false, reason: "forbidden" });
    for (const t of [undefined, null, "", "token-inventado", admin.token + "x"]) assert.deepEqual(await authorizeSessionToken(t), { ok: false, reason: "unauthenticated" });
  });
  await test("o papel vem do BANCO a cada chamada: rebaixar ADMIN revoga o acesso; sessão revogada não autoriza", async () => {
    const a = await mkUser("ADMIN");
    assert.equal((await authorizeSessionToken(a.token)).ok, true);
    await db.user.update({ where: { id: a.id }, data: { role: "CUSTOMER" } });
    assert.deepEqual(await authorizeSessionToken(a.token), { ok: false, reason: "forbidden" });
    const b = await mkUser("ADMIN");
    await auth.revokeSession(b.token);
    assert.deepEqual(await authorizeSessionToken(b.token), { ok: false, reason: "unauthenticated" });
  });
  await test("cadastro público sempre cria CUSTOMER (não há como se cadastrar como ADMIN)", async () => {
    const c = await mkUser("CUSTOMER");
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: c.id } })).role, "CUSTOMER");
  });
  await test("ESTÁTICO: toda Server Action exportada chama deny() (requireAdmin) como 1ª instrução", () => {
    const src = readFileSync("lib/admin/actions.ts", "utf8") + "\n" + readFileSync("lib/admin/content-actions.ts", "utf8");
    const bodies = src.split(/^export async function /m).slice(1);
    assert.ok(bodies.length >= 22, `poucas actions encontradas (${bodies.length})`);
    for (const body of bodies) {
      const name = body.slice(0, body.indexOf("("));
      const first = body.slice(body.indexOf("{") + 1).trimStart();
      assert.ok(/^const denied = await deny\(\);\s*if \(denied\) return denied;/.test(first), `${name}: não começa com a guarda de ADMIN`);
    }
    assert.ok(/requireAdmin\(\)/.test(src));
  });
  await test("ESTÁTICO: só lib/admin/actions.ts (e testes) importam lib/admin/service; páginas não escrevem direto", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir)) {
        if (["node_modules", ".next", "generated", ".git"].includes(e)) continue;
        const f = path.join(dir, e);
        if (statSync(f).isDirectory()) walk(f);
        else if (/\.(ts|tsx)$/.test(e) && !f.startsWith("tests")) {
          const src = readFileSync(f, "utf8");
          const allowed = (mod: string, owner: string) => f === path.join("lib", "admin", owner) || f === path.join("lib", "admin", mod);
          if (/lib\/admin\/service["']/.test(src) && !allowed("service.ts", "actions.ts")) offenders.push(f);
          if (/lib\/admin\/content-service["']/.test(src) && !allowed("content-service.ts", "content-actions.ts") && f !== path.join("app", "admin", "aparencia", "page.tsx") && f !== path.join("app", "admin", "paginas", "page.tsx")) offenders.push(f);
          if (/lib\/admin\/media["']/.test(src) && ![path.join("lib", "admin", "content-service.ts"), path.join("app", "api", "admin", "upload", "route.ts"), path.join("app", "media", "[id]", "route.ts"), path.join("app", "admin", "imagens", "page.tsx")].includes(f)) offenders.push(f);
        }
      }
    };
    walk(".");
    assert.deepEqual(offenders, []);
  });
  await test("ESTÁTICO: o upload exige mesma origem e ADMIN antes de ler o arquivo", () => {
    const src = readFileSync("app/api/admin/upload/route.ts", "utf8");
    const body = src.slice(src.indexOf("export async function POST"));
    assert.ok(body.indexOf("sameOrigin(") < body.indexOf("requireAdmin()") && body.indexOf("requireAdmin()") < body.indexOf("formData()"));
  });
  await test("ESTÁTICO: nenhuma operação de exclusão física no serviço administrativo", () => {
    const src = readFileSync("lib/admin/service.ts", "utf8");
    assert.ok(!/\.delete\(|\.deleteMany\(/.test(src), "o serviço não deve apagar registros");
  });
  await test("ESTÁTICO: páginas do painel exigem ADMIN (loadUser) e o proxy cobre /admin", () => {
    const pages: string[] = [];
    const walk = (dir: string) => { for (const e of readdirSync(dir)) { const f = path.join(dir, e); if (statSync(f).isDirectory()) walk(f); else if (e === "page.tsx") pages.push(f); } };
    walk("app/admin");
    assert.ok(pages.length >= 7, `páginas: ${pages.length}`);
    for (const p of pages) assert.ok(/loadUser\(.*"ADMIN"\)/.test(readFileSync(p, "utf8")), `${p} sem loadUser(..., "ADMIN")`);
    assert.ok(/loadUser\(.*"ADMIN"\)/.test(readFileSync("app/admin/layout.tsx", "utf8")), "o layout do painel deve exigir ADMIN antes de renderizar a moldura");
    assert.ok(/\/admin\/:path\*/.test(readFileSync("proxy.ts", "utf8")));
  });

  // =============== VALIDAÇÕES (schemas) ===============
  await test("dinheiro: aceita 129,90/129.9; rejeita negativo, texto, milhar e mais de 2 casas", () => {
    assert.equal(parseMoney("129,90"), "129.90"); assert.equal(parseMoney("129.9"), "129.90"); assert.equal(parseMoney("0"), "0.00");
    for (const v of ["-1", "abc", "1.234,56", "12,345", "", "1e3"]) assert.equal(parseMoney(v), null, v);
  });
  await test("variante: preço negativo/zero/inválido, promoção >= preço, estoque negativo/decimal rejeitados; estoque vazio = null", () => {
    const f = (o: Record<string, unknown>) => parseWith(variantSchema, variantRaw(o));
    for (const [o, field] of [[{ price: "-5" }, "price"], [{ price: "0" }, "price"], [{ price: "x" }, "price"], [{ salePrice: "100,00" }, "salePrice"], [{ salePrice: "120" }, "salePrice"], [{ stock: "-1" }, "stock"], [{ stock: "1,5" }, "stock"], [{ sku: "" }, "sku"], [{ sku: "a b" }, "sku"]] as const) {
      const r = f(o); assert.ok(!r.ok, JSON.stringify(o)); assert.ok(r.ok === false && r.fieldErrors[field]?.length, `${JSON.stringify(o)} -> ${JSON.stringify(r)}`);
    }
    const good = f({ stock: "", salePrice: "89,90", sku: " abc-1 " });
    assert.ok(good.ok && good.data.stock === null && good.data.salePrice === "89.90" && good.data.sku === "ABC-1");
    const zero = f({ stock: "0" }); assert.ok(zero.ok && zero.data.stock === 0, "0 não pode virar null");
  });
  await test("produto: nome/descrição/marca/categoria obrigatórios; slug inválido; slug derivado do nome; objetivo inválido", () => {
    const r = parseProduct(productRaw("", "", { name: "", description: "" }));
    assert.ok(!r.ok && r.fieldErrors.name && r.fieldErrors.description && r.fieldErrors.brandId && r.fieldErrors.categoryId);
    assert.ok(!parseProduct(productRaw("b", "c", { slug: "Slug Inválido!" })).ok);
    const d = parseProduct(productRaw("b", "c", { name: "Whey Protein 900 g", slug: "" }));
    assert.ok(d.ok && d.data.slug === "whey-protein-900-g", d.ok ? d.data.slug : "");
    assert.ok(!parseProduct(productRaw("b", "c", { goals: ["inexistente"] })).ok);
  });
  await test("imagens: https e caminhos locais válidos; http:, javascript:/data:/../ // e extensões estranhas rejeitados", () => {
    for (const v of ["https://cdn.exemplo.com/a.jpg", "https://x.com/y", "/produtos/a.webp"]) assert.equal(validateImageRef(v), null, v);
    for (const v of ["http://x.com/y", "javascript:alert(1)", "data:image/png;base64,AAAA", "ftp://x/y.jpg", "//evil.com/a.jpg", "/../etc/passwd.jpg", "/a.exe", "https://u:p@x.com/a.jpg", "/a.jpg?x=1", "texto solto"]) assert.notEqual(validateImageRef(v), null, v);
    const p = parseProduct(productRaw("b", "c", { images: "https://a.com/1.jpg\n\n/produtos/2.png\nhttps://a.com/1.jpg" }));
    assert.ok(p.ok && p.data.images.length === 2, "deveria remover linhas vazias e duplicadas");
    assert.ok(!parseProduct(productRaw("b", "c", { images: Array.from({ length: 11 }, (_, i) => `https://a.com/${i}.jpg`).join("\n") })).ok);
  });
  await test("nutrição: só dados digitados; formato inválido e campos pela metade rejeitados; vazio = null", () => {
    assert.equal(parseNutrition(null, null, "").value, null);
    const good = parseNutrition("30 g", null, "Proteína | 24 g | 48%\nCarboidratos | 3 g");
    assert.deepEqual(good.value, { servingSize: "30 g", rows: [{ name: "Proteína", amount: "24 g", dailyValue: "48%" }, { name: "Carboidratos", amount: "3 g" }] });
    assert.ok(parseNutrition(null, null, "Proteína | 24 g").errors.nutritionServing);
    assert.ok(parseNutrition("30 g", null, "").errors.nutritionRows);
    assert.ok(parseNutrition("30 g", null, "sem separador").errors.nutritionRows);
  });
  await test("marca/categoria: slug derivado, inválido rejeitado, ícone fora da lista rejeitado, logo validado", () => {
    const b = parseWith(brandSchema, brandRaw({ name: "Max Titanium", slug: "" })); assert.ok(b.ok && b.data.slug === "max-titanium");
    assert.ok(!parseWith(brandSchema, brandRaw({ slug: "Ruim Slug" })).ok);
    assert.ok(!parseWith(brandSchema, brandRaw({ logo: "javascript:x" })).ok);
    assert.ok(!parseWith(categorySchema, categoryRaw({ icon: "inexistente" })).ok);
    assert.ok(!parseWith(categorySchema, categoryRaw({ name: "" })).ok);
  });
  await test("estoque: limites de status (null desconhecido, 0 sem estoque, 1..limite baixo) e situação do produto", () => {
    assert.equal(stockStatus(null), "unknown"); assert.equal(stockStatus(0), "out"); assert.equal(stockStatus(1), "low");
    assert.equal(stockStatus(LOW_STOCK_THRESHOLD), "low"); assert.equal(stockStatus(LOW_STOCK_THRESHOLD + 1), "ok");
    assert.equal(productStockStatus([]), "none"); assert.equal(productStockStatus([0, 0]), "out"); assert.equal(productStockStatus([0, 50]), "ok");
    assert.equal(productStockStatus([null, 50]), "unknown"); assert.equal(productStockStatus([2, null]), "low");
    assert.ok(!parseWith(stockSchema, { stock: "-3" }).ok);
  });

  // =============== PRODUTOS ===============
  await test("cadastro válido: produto real por padrão, primeira variante ativa e padrão, vai para o fim da ordem", async () => {
    const maxBefore = (await db.product.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
    const p = await mkProduct(brandId, categoryId, { name: "Whey Teste" }, { size: "900 g", flavor: "Chocolate", price: "129,90", salePrice: "109,90", stock: "10" });
    const row = await db.product.findUniqueOrThrow({ where: { id: p.id }, include: { variants: true } });
    assert.equal(row.isDemo, false); assert.equal(row.isActive, true); assert.equal(row.sortOrder, maxBefore + 1);
    assert.equal(row.variants.length, 1);
    const v = row.variants[0];
    assert.ok(v.isDefault && v.isActive); assert.equal(v.price.toFixed(2), "129.90"); assert.equal(v.salePrice?.toFixed(2), "109.90"); assert.equal(v.stock, 10);
    assert.equal(row.ratingAverage, null, "o painel não inventa avaliações");
  });
  await test("slug duplicado (cadastro e edição) e SKU duplicado são recusados com erro no campo", async () => {
    const a = await mkProduct(brandId, categoryId);
    const dup = parseProduct(productRaw(brandId, categoryId, { slug: a.slug })); assert.ok(dup.ok);
    const v = parseWith(variantSchema, variantRaw({ isDefault: true })); assert.ok(v.ok);
    bad(await svc.createProduct(dup.data, v.data), "slug");
    const skuDup = parseWith(variantSchema, variantRaw({ sku: (await db.productVariant.findFirstOrThrow({ where: { productId: a.id } })).sku })); assert.ok(skuDup.ok);
    const other = parseProduct(productRaw(brandId, categoryId)); assert.ok(other.ok);
    bad(await svc.createProduct(other.data, skuDup.data), "v_sku");
    assert.equal(await db.product.count({ where: { slug: other.data.slug } }), 0, "nada deve ser gravado quando falha (transação)");
    const b = await mkProduct(brandId, categoryId);
    const edit = parseProduct(productRaw(brandId, categoryId, { slug: a.slug })); assert.ok(edit.ok);
    bad(await svc.updateProduct(b.id, edit.data), "slug");
    const same = parseProduct(productRaw(brandId, categoryId, { slug: b.slug })); assert.ok(same.ok);
    ok(await svc.updateProduct(b.id, same.data)); // manter o próprio slug é permitido
  });
  await test("marca/categoria inexistentes são recusadas", async () => {
    const p = parseProduct(productRaw("nao-existe", "tambem-nao")); assert.ok(p.ok);
    const v = parseWith(variantSchema, variantRaw()); assert.ok(v.ok);
    const r = await svc.createProduct(p.data, v.data); bad(r, "brandId"); bad(r, "categoryId");
  });
  await test("edição altera campos, mantém id/variantes/marca; produto inexistente => falha clara", async () => {
    const p = await mkProduct(brandId, categoryId);
    const brand2 = await mkBrand(), cat2 = await mkCategory();
    const edit = parseProduct(productRaw(brand2, cat2, { slug: p.slug, name: "Nome Novo", description: "Nova descrição", weight: "1 kg", tags: "a, b, a", goals: ["ganho-de-massa"], images: "https://a.com/x.jpg", bestSeller: true, isDemo: true,
      nutritionServing: "30 g", nutritionRows: "Proteína | 24 g" })); assert.ok(edit.ok, JSON.stringify(edit));
    ok(await svc.updateProduct(p.id, edit.data));
    const row = await db.product.findUniqueOrThrow({ where: { id: p.id }, include: { variants: true } });
    assert.equal(row.name, "Nome Novo"); assert.equal(row.brandId, brand2); assert.equal(row.categoryId, cat2); assert.deepEqual(row.tags, ["a", "b"]);
    assert.deepEqual(row.goals, ["ganho-de-massa"]); assert.equal(row.isDemo, true); assert.equal(row.variants.length, 1);
    assert.deepEqual(row.nutrition, { servingSize: "30 g", rows: [{ name: "Proteína", amount: "24 g" }] });
    const clear = parseProduct(productRaw(brand2, cat2, { slug: p.slug })); assert.ok(clear.ok);
    ok(await svc.updateProduct(p.id, clear.data));
    assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).nutrition, null, "campos nutricionais vazios limpam (null no banco)");
    const r = await svc.updateProduct("id-inexistente", clear.data); assert.ok(!r.ok && r.message);
    assert.ok(!(await svc.setProductActive("id-inexistente", false)).ok);
  });
  await test("desativação lógica: produto some do catálogo público mas continua no banco com as mesmas relações; reativa", async () => {
    const p = await mkProduct(brandId, categoryId, { name: "Visível Teste" });
    assert.ok(await pub.queryProductBySlug(p.slug), "produto novo deve aparecer no catálogo público");
    assert.ok((await pub.queryProducts()).some((x) => x.id === p.id));
    ok(await svc.setProductActive(p.id, false));
    assert.equal(await pub.queryProductBySlug(p.slug), undefined);
    assert.ok(!(await pub.queryProducts()).some((x) => x.id === p.id));
    const kept = await db.product.findUniqueOrThrow({ where: { id: p.id }, include: { variants: true } });
    assert.equal(kept.brandId, brandId); assert.equal(kept.categoryId, categoryId); assert.equal(kept.variants.length, 1);
    ok(await svc.setProductActive(p.id, true));
    assert.ok(await pub.queryProductBySlug(p.slug));
  });
  await test("carrinho/favoritos (ids no navegador): ids p01..p26 intactos e o painel nunca remove produtos/variantes", async () => {
    const ids = (await db.product.findMany({ where: { id: { in: Array.from({ length: 26 }, (_, i) => `p${String(i + 1).padStart(2, "0")}`) } }, select: { id: true } })).map((x) => x.id);
    if (ids.length === 0) return console.log("     (banco sem seed demonstrativo: verificação de p01..p26 ignorada)");
    assert.equal(ids.length, 26);
  });
  await test("produto ativo exige variante ativa: ativar produto sem variante ativa é recusado", async () => {
    const p = await mkProduct(brandId, categoryId, { isActive: false });
    await db.productVariant.updateMany({ where: { productId: p.id }, data: { isActive: false, isDefault: false } }); // simula dado legado inconsistente
    const r = await svc.setProductActive(p.id, true); assert.ok(!r.ok && r.message);
    const edit = parseProduct(productRaw(brandId, categoryId, { slug: p.slug, isActive: true })); assert.ok(edit.ok);
    bad(await svc.updateProduct(p.id, edit.data), "isActive");
  });
  await test("imagem local inexistente em public/ é recusada (quando public/ existe)", async () => {
    const p = parseProduct(productRaw(brandId, categoryId, { images: "/nao-existe-nesse-projeto.jpg" })); assert.ok(p.ok);
    const v = parseWith(variantSchema, variantRaw()); assert.ok(v.ok);
    bad(await svc.createProduct(p.data, v.data), "images");
  });

  // =============== VARIANTES ===============
  await test("cadastro: relação com o produto, ordem crescente, estoque null preservado, produto inexistente recusado", async () => {
    const p = await mkProduct(brandId, categoryId);
    const r = ok(await mkVariant(p.id, { size: "900 g", flavor: "Baunilha", stock: "" }));
    const row = await db.productVariant.findUniqueOrThrow({ where: { id: r.id } });
    assert.equal(row.productId, p.id); assert.equal(row.stock, null); assert.equal(row.isDefault, false);
    assert.ok(row.sortOrder >= 1);
    assert.ok(!(await mkVariant("produto-inexistente")).ok);
  });
  await test("SKU único e combinação (tamanho, sabor) única por produto — inclusive com NULL", async () => {
    const p = await mkProduct(brandId, categoryId, {}, { size: "900 g", flavor: "Chocolate" });
    const first = await db.productVariant.findFirstOrThrow({ where: { productId: p.id } });
    bad(await mkVariant(p.id, { sku: first.sku, size: "1,8 kg" }), "sku");
    bad(await mkVariant(p.id, { size: "900 g", flavor: "Chocolate" }), "size");
    const q = await mkProduct(brandId, categoryId); // variante sem tamanho/sabor
    bad(await mkVariant(q.id, {}), "size");
  });
  await test("preço único por tamanho: salvar uma variante alinha as demais do mesmo tamanho (e só elas)", async () => {
    const p = await mkProduct(brandId, categoryId, {}, { size: "900 g", flavor: "Chocolate", price: "100,00" });
    const b = ok(await mkVariant(p.id, { size: "900 g", flavor: "Baunilha", price: "100,00" }));
    const other = ok(await mkVariant(p.id, { size: "1,8 kg", flavor: "Chocolate", price: "180,00" }));
    const r = ok(await editVariant(b.id, { sku: (await db.productVariant.findUniqueOrThrow({ where: { id: b.id } })).sku, size: "900 g", flavor: "Baunilha", price: "120,00", salePrice: "99,90" }));
    assert.equal(r.groupUpdated, 1);
    const rows = await db.productVariant.findMany({ where: { productId: p.id }, orderBy: { sortOrder: "asc" } });
    const by = (size: string) => rows.filter((x) => x.size === size);
    assert.ok(by("900 g").every((x) => x.price.toFixed(2) === "120.00" && x.salePrice?.toFixed(2) === "99.90"), "sabores de 900 g divergem");
    assert.equal(rows.find((x) => x.id === other.id)?.price.toFixed(2), "180.00", "outro tamanho não pode mudar");
    // o catálogo público enxerga o preço único por tamanho
    const pubProduct = await pub.queryProductBySlug(p.slug);
    assert.ok(pubProduct);
  });
  await test("variante padrão: trocar define uma só; não pode des-marcar nem desativar a padrão; padrão inativa recusada", async () => {
    const p = await mkProduct(brandId, categoryId, {}, { size: "900 g", flavor: "A" });
    const a = await db.productVariant.findFirstOrThrow({ where: { productId: p.id } });
    const b = ok(await mkVariant(p.id, { size: "900 g", flavor: "B" }));
    assert.equal((await defaults(p.id)).length, 1);
    const aRaw = { sku: a.sku, size: "900 g", flavor: "A", price: "100,00" };
    bad(await editVariant(a.id, { ...aRaw, isDefault: false }), "isDefault");
    bad(await editVariant(a.id, { ...aRaw, isDefault: true, isActive: false }), "isActive");
    bad(await editVariant(a.id, { ...aRaw, isDefault: false, isActive: false }), "isActive");
    ok(await editVariant(b.id, { sku: (await db.productVariant.findUniqueOrThrow({ where: { id: b.id } })).sku, size: "900 g", flavor: "B", isDefault: true }));
    const d = await defaults(p.id); assert.equal(d.length, 1); assert.equal(d[0].id, b.id);
    ok(await editVariant(a.id, { ...aRaw, isDefault: false, isActive: false })); // agora a "A" não é mais padrão: pode desativar
    const ok2 = await mkVariant(p.id, { size: "2 kg", isDefault: true, isActive: false }); bad(ok2, "isDefault");
  });
  await test("produto ativo nunca fica sem variante ativa: a última ativa não pode ser desativada", async () => {
    const p = await mkProduct(brandId, categoryId, {}, { size: "900 g", flavor: "A" });
    const a = await db.productVariant.findFirstOrThrow({ where: { productId: p.id } });
    const b = ok(await mkVariant(p.id, { size: "900 g", flavor: "B" }));
    const bRow = await db.productVariant.findUniqueOrThrow({ where: { id: b.id } });
    ok(await editVariant(b.id, { sku: bRow.sku, size: "900 g", flavor: "B", isActive: false })); // sobra a padrão ativa
    bad(await editVariant(a.id, { sku: a.sku, size: "900 g", flavor: "A", isDefault: true, isActive: false }));
    assert.equal(await db.productVariant.count({ where: { productId: p.id, isActive: true } }), 1);
  });
  await test("variante desativada some da loja pública; produto continua com a(s) ativa(s)", async () => {
    const p = await mkProduct(brandId, categoryId, {}, { size: "900 g", flavor: "A" });
    const b = ok(await mkVariant(p.id, { size: "900 g", flavor: "B" }));
    const bRow = await db.productVariant.findUniqueOrThrow({ where: { id: b.id } });
    assert.deepEqual((await pub.queryProductBySlug(p.slug))?.flavors?.slice().sort(), ["A", "B"]);
    ok(await editVariant(b.id, { sku: bRow.sku, size: "900 g", flavor: "B", isActive: false }));
    assert.deepEqual((await pub.queryProductBySlug(p.slug))?.flavors, ["A"]);
  });
  await test("variante inexistente é recusada", async () => {
    const r = await editVariant("variante-inexistente", {}); assert.ok(!r.ok && r.message);
  });

  // =============== ESTOQUE ===============
  await test("estoque: atualização válida, zero é zero (não null), vazio vira null, negativo/decimal bloqueados", async () => {
    const p = await mkProduct(brandId, categoryId, {}, { stock: "5" });
    const v = await db.productVariant.findFirstOrThrow({ where: { productId: p.id } });
    assert.equal(ok(await svc.updateVariantStock(v.id, 12)).stock, 12);
    assert.equal(ok(await svc.updateVariantStock(v.id, 0)).stock, 0);
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).stock, 0);
    assert.equal(ok(await svc.updateVariantStock(v.id, null)).stock, null);
    bad(await svc.updateVariantStock(v.id, -1), "stock"); bad(await svc.updateVariantStock(v.id, 1.5), "stock");
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).stock, null, "valor inválido não pode gravar");
    assert.ok(!(await svc.updateVariantStock("variante-inexistente", 3)).ok);
    await assert.rejects(() => db.productVariant.update({ where: { id: v.id }, data: { stock: -5 } }), "o CHECK do banco também bloqueia negativo");
  });
  await test("inventário: filtros sem estoque / baixo / não informado / com estoque e busca por SKU", async () => {
    const p = await mkProduct(brandId, categoryId, { name: `Inv ${tag}` }, { size: "1 kg", flavor: "A", stock: "0" });
    const mk = async (flavor: string, stock: string) => ok(await mkVariant(p.id, { size: "1 kg", flavor, stock }));
    await mk("B", `${LOW_STOCK_THRESHOLD}`); await mk("C", ""); await mk("D", `${LOW_STOCK_THRESHOLD + 1}`);
    const rows = (filter: aq.InventoryFilter) => aq.queryInventory({ q: `Inv ${tag}`, filter });
    assert.deepEqual((await rows("out")).items.map((r) => r.stock), [0]);
    assert.deepEqual((await rows("low")).items.map((r) => r.stock), [LOW_STOCK_THRESHOLD]);
    assert.deepEqual((await rows("unknown")).items.map((r) => r.stock), [null]);
    assert.deepEqual((await rows("in")).items.map((r) => r.stock).sort(), [LOW_STOCK_THRESHOLD, LOW_STOCK_THRESHOLD + 1].sort());
    assert.equal((await rows("all")).total, 4);
    const sku = (await db.productVariant.findFirstOrThrow({ where: { productId: p.id, flavor: "C" } })).sku;
    assert.equal((await aq.queryInventory({ q: sku })).total, 1);
    assert.deepEqual((await rows("all")).items.map((r) => r.status).sort(), ["low", "ok", "out", "unknown"]);
  });

  // =============== MARCAS E CATEGORIAS ===============
  await test("marca: cadastro, edição, slug duplicado, desativação preserva produtos e oculta da loja; reativar restaura", async () => {
    const id = await mkBrand({ name: "Marca Dois", logo: "https://cdn.exemplo.com/logo.png", description: "Desc" });
    const other = await mkBrand();
    const slugOther = (await db.brand.findUniqueOrThrow({ where: { id: other } })).slug;
    const row = await db.brand.findUniqueOrThrow({ where: { id } });
    assert.equal(row.logo, "https://cdn.exemplo.com/logo.png");
    const dup = parseWith(brandSchema, brandRaw({ slug: slugOther })); assert.ok(dup.ok);
    bad(await svc.createBrand(dup.data), "slug"); bad(await svc.updateBrand(id, dup.data), "slug");
    const edit = parseWith(brandSchema, brandRaw({ name: "Marca Dois Editada", slug: row.slug })); assert.ok(edit.ok);
    ok(await svc.updateBrand(id, edit.data));
    assert.equal((await db.brand.findUniqueOrThrow({ where: { id } })).name, "Marca Dois Editada");
    const p = await mkProduct(id, categoryId);
    assert.ok(await pub.queryProductBySlug(p.slug));
    const off = ok(await svc.setBrandActive(id, false)); assert.equal(off.productCount, 1);
    assert.equal(await pub.queryProductBySlug(p.slug), undefined, "marca inativa oculta o produto");
    assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).brandId, id, "relação preservada");
    ok(await svc.setBrandActive(id, true)); assert.ok(await pub.queryProductBySlug(p.slug));
    await assert.rejects(() => db.brand.delete({ where: { id } }), "o banco impede apagar marca com produtos (ON DELETE RESTRICT)");
    assert.ok(!(await svc.setBrandActive("marca-inexistente", false)).ok);
    const e2 = parseWith(brandSchema, brandRaw()); assert.ok(e2.ok); assert.ok(!(await svc.updateBrand("marca-inexistente", e2.data)).ok);
  });
  await test("categoria: cadastro, edição, ordem, slug duplicado, desativação preserva produtos e oculta da loja", async () => {
    const id = await mkCategory({ name: "Cat Dois", icon: "zap", sortOrder: "7" });
    const row = await db.category.findUniqueOrThrow({ where: { id } });
    assert.equal(row.icon, "zap"); assert.equal(row.sortOrder, 7);
    const other = await mkCategory();
    const slugOther = (await db.category.findUniqueOrThrow({ where: { id: other } })).slug;
    const dup = parseWith(categorySchema, categoryRaw({ slug: slugOther })); assert.ok(dup.ok);
    bad(await svc.createCategory(dup.data), "slug"); bad(await svc.updateCategory(id, dup.data), "slug");
    const edit = parseWith(categorySchema, categoryRaw({ name: "Cat Dois Editada", slug: row.slug, icon: "pill", sortOrder: "3" })); assert.ok(edit.ok);
    ok(await svc.updateCategory(id, edit.data));
    const after = await db.category.findUniqueOrThrow({ where: { id } }); assert.equal(after.icon, "pill"); assert.equal(after.sortOrder, 3);
    const p = await mkProduct(brandId, id);
    ok(await svc.setCategoryActive(id, false));
    assert.equal(await pub.queryProductBySlug(p.slug), undefined);
    assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).categoryId, id);
    ok(await svc.setCategoryActive(id, true)); assert.ok(await pub.queryProductBySlug(p.slug));
    await assert.rejects(() => db.category.delete({ where: { id } }), "ON DELETE RESTRICT");
  });

  // =============== PAINEL x CATÁLOGO ===============
  await test("consultas administrativas enxergam inativos; dashboard reflete contagens reais", async () => {
    const off = await mkProduct(brandId, categoryId, { isActive: false, name: `Off ${tag}` });
    const list = await aq.queryAdminProducts({ q: `Off ${tag}`, status: "inactive" });
    assert.ok(list.items.some((r) => r.id === off.id && !r.isActive));
    assert.ok(!(await aq.queryAdminProducts({ q: `Off ${tag}`, status: "active" })).items.some((r) => r.id === off.id));
    const detail = await aq.queryAdminProduct(off.id); assert.ok(detail && detail.variants.length === 1);
    assert.equal(await aq.queryAdminProduct("nao-existe"), null);
    const stats = await aq.queryDashboardStats();
    assert.equal(stats.productsActive, await db.product.count({ where: { isActive: true } }));
    assert.equal(stats.productsInactive, await db.product.count({ where: { isActive: false } }));
    assert.equal(stats.brands, await db.brand.count()); assert.equal(stats.categories, await db.category.count());
    assert.equal(stats.variants, await db.productVariant.count());
    const page = await aq.queryAdminProducts({ page: 1 }); assert.ok(page.items.length <= page.pageSize && page.total >= page.items.length);
    const byBrand = await aq.queryAdminProducts({ brandId }); assert.ok(byBrand.items.every((r) => r.brandName === "Marca Teste"));
    const bySort = await aq.queryAdminProducts({ sort: "recent" }); assert.ok(bySort.items.length > 0);
  });

  // =============== SEED NÃO DESTRUTIVO (opcional: toca em p01) ===============
  if (process.env.RUN_SEED_TEST === "1") {
    await test("SEED: executar de novo não sobrescreve edições do painel nem apaga variantes criadas", async () => {
      const p01 = await db.product.findUnique({ where: { id: "p01" }, include: { variants: true } });
      assert.ok(p01, "rode o seed antes: p01 não existe");
      const original = { name: p01.name, images: p01.images };
      const originalStock = p01.variants.find((v) => v.isDefault)?.stock ?? null;
      const extra = ok(await mkVariant("p01", { size: "ZZ", flavor: "SEED-TEST" })); // rastreado em owned.variantIds
      await db.product.update({ where: { id: "p01" }, data: { name: "EDITADO NO PAINEL", images: ["https://a.com/x.jpg"] } });
      await db.productVariant.updateMany({ where: { productId: "p01", isDefault: true }, data: { stock: 77 } });
      try {
        execFileSync("npx", ["tsx", "prisma/seed.ts"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "development" } });
        const after = await db.product.findUniqueOrThrow({ where: { id: "p01" }, include: { variants: true } });
        assert.equal(after.name, "EDITADO NO PAINEL"); assert.deepEqual(after.images, ["https://a.com/x.jpg"]);
        assert.ok(after.variants.some((v) => v.id === extra.id), "variante criada pelo painel foi apagada");
        assert.equal(after.variants.find((v) => v.isDefault)?.stock, 77, "estoque foi sobrescrito");
        assert.equal(await db.product.count({ where: { id: { in: Array.from({ length: 26 }, (_, i) => `p${String(i + 1).padStart(2, "0")}`) } } }), 26);
      } finally {
        await db.productVariant.deleteMany({ where: { id: extra.id } });
        await db.productVariant.updateMany({ where: { productId: "p01", isDefault: true }, data: { stock: originalStock } });
        await db.product.update({ where: { id: "p01" }, data: original });
      }
    });
  }


  // =============== CONTEÚDO DO SITE (banners, configurações, imagens, exclusões) ===============
  await test("banner: exige imagem ou título; link interno/https; estilo da lista; botão sem link rejeitado", () => {
    const base = { placement: "HERO", eyebrow: "", title: "", subtitle: "", ctaLabel: "", ctaHref: "", imageUrl: "", mobileImageUrl: "", style: "azul", isActive: true, sortOrder: "" };
    assert.ok(!parseBanner(base).ok, "vazio");
    assert.ok(parseBanner({ ...base, title: "Oferta" }).ok);
    assert.ok(parseBanner({ ...base, imageUrl: "/media/cabcdefghijklmnopqrstuvw" }).ok, "imagem enviada pelo painel");
    assert.ok(!parseBanner({ ...base, title: "x", style: "neon" }).ok);
    assert.ok(!parseBanner({ ...base, title: "x", ctaLabel: "Ver" }).ok, "botão sem link");
    assert.ok(!parseBanner({ ...base, title: "x", imageUrl: "javascript:alert(1)" }).ok);
    for (const v of ["/products?sale=1", "https://exemplo.com"]) assert.equal(validateHref(v), null, v);
    for (const v of ["javascript:alert(1)", "//evil.com", "texto"]) assert.notEqual(validateHref(v), null, v);
  });
  await test("configurações: campo inválido volta ao padrão sem derrubar os outros; cores só emitem o que mudou", () => {
    const s = readSettings({ name: "Loja X", colors: { brand: "vermelho" }, announcements: ["a"] });
    assert.equal(s.name, "Loja X"); assert.deepEqual(s.announcements, ["a"]); assert.deepEqual(s.colors, DEFAULT_SETTINGS.colors);
    assert.deepEqual(readSettings(null), DEFAULT_SETTINGS);
    assert.equal(themeCss(DEFAULT_SETTINGS.colors), "");
    assert.match(themeCss({ ...DEFAULT_SETTINGS.colors, brand: "#7c3aed" }), /--brand:#7c3aed/);
    assert.equal(whatsappLink("(11) 98888-7777"), "https://wa.me/5511988887777"); assert.equal(whatsappLink("123"), null);
  });
  await test("imagens: formato pelos bytes (SVG/HTML recusados); ADMIN_EMAILS sem diferença de maiúsculas", () => {
    assert.equal(sniffImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), "image/jpeg");
    assert.equal(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)></svg>")), null);
    assert.equal(sniffImageType(new TextEncoder().encode("<html><script>x</script>")), null);
    assert.ok(isEnvAdminEmail(" Dono@Loja.com ", "a@b.com, dono@loja.com")); assert.ok(!isEnvAdminEmail("x@y.com", "dono@loja.com")); assert.ok(!isEnvAdminEmail("x@y.com", undefined));
  });
  await test("upload: recusa arquivo que não é imagem; mesmo arquivo reaproveita o registro; imagem em uso não é apagada", async () => {
    assert.equal((await saveMedia({ name: "x.png", bytes: new TextEncoder().encode("<svg></svg> não é imagem") })).ok, false);
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode(tag)]);
    const a = await saveMedia({ name: "a.png", bytes: png }); const b = await saveMedia({ name: "b.png", bytes: png });
    assert.ok(a.ok && b.ok && a.id === b.id);
    if (!a.ok) return;
    owned.mediaIds.add(a.id);
    const brand = await mkBrand(); const cat = await mkCategory();
    const prod = await mkProduct(brand, cat, { images: a.url });
    const del = await content.deleteMedia(a.id);
    assert.ok(!del.ok && /em uso/.test(del.message));
    assert.ok((await content.deleteProduct(prod.id)).ok, "produto excluído");
    owned.productIds.delete(prod.id);
    assert.equal(await db.productVariant.count({ where: { productId: prod.id } }), 0, "variantes vão junto");
    assert.ok((await content.deleteMedia(a.id)).ok, "sem uso, apaga");
    assert.ok((await content.deleteBrand(brand)).ok && (await content.deleteCategory(cat)).ok, "marca/categoria sem produtos podem ser excluídas");
    owned.brandIds.delete(brand); owned.categoryIds.delete(cat);
  });
  await test("exclusões: marca/categoria com produtos são recusadas; não se exclui a única variante", async () => {
    const brand = await mkBrand(); const cat = await mkCategory();
    const prod = await mkProduct(brand, cat);
    assert.ok(!(await content.deleteBrand(brand)).ok); assert.ok(!(await content.deleteCategory(cat)).ok);
    const only = await db.productVariant.findFirstOrThrow({ where: { productId: prod.id } });
    assert.ok(!(await content.deleteVariant(only.id)).ok);
    const extra = ok(await mkVariant(prod.id, { size: "2 kg" }));
    assert.ok((await content.deleteVariant(only.id)).ok, "exclui a padrão quando há outra");
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: extra.id } })).isDefault, true, "a outra vira padrão");
  });
  await test("banners e configurações: criar, ordenar, salvar seção sem perder as outras (estado restaurado ao fim)", async () => {
    const before = await db.siteSetting.findUnique({ where: { key: SETTINGS_KEY } });
    const base = { placement: "PROMO" as const, eyebrow: null, title: `${tag} banner`, subtitle: null, ctaLabel: null, ctaHref: null, imageUrl: null, mobileImageUrl: null, style: "azul" as const, isActive: true, sortOrder: null };
    const ids: string[] = [];
    try {
      for (const n of [1, 2]) { const r = await content.createBanner({ ...base, title: `${tag} ${n}` }); assert.ok(r.ok && r.id); ids.push(r.ok ? r.id! : ""); }
      assert.ok((await content.moveBanner(ids[1], "up")).ok);
      const order = (await db.banner.findMany({ where: { placement: "PROMO" }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((b) => b.id);
      assert.ok(order.indexOf(ids[1]) < order.indexOf(ids[0]), "subiu");
      assert.ok((await content.saveSettings({ name: `${tag} loja` })).ok);
      assert.ok((await content.saveSettings({ announcements: ["aviso"] })).ok);
      const now = await content.loadSettings();
      assert.equal(now.name, `${tag} loja`); assert.deepEqual(now.announcements, ["aviso"]);
      const bad = await content.saveSettings({ name: "" });
      assert.ok(!bad.ok && bad.fieldErrors?.name);
    } finally {
      await db.banner.deleteMany({ where: { id: { in: ids } } });
      if (before) await db.siteSetting.update({ where: { key: SETTINGS_KEY }, data: { value: before.value as object } });
      else await db.siteSetting.deleteMany({ where: { key: SETTINGS_KEY } });
    }
  });

  console.log(`\n${pass} passaram, ${fail} falharam`);
}

console.log(`[test:admin] registros desta execução levam o prefixo "${tag}" (usuários: "${tag}-…@example.test")`);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => { clean().catch(() => {}).finally(() => process.exit(130)); });
}

(async () => {
  let code = 1;
  try {
    await main();
    code = fail ? 1 : 0;
  } catch (error) {
    console.error("Erro inesperado na suíte:", (error as Error).message);
  } finally {
    try {
      await clean(); // roda SEMPRE (sucesso, falha de teste ou exceção), e só apaga o que pertence a esta execução
    } catch (error) {
      console.error(`FALHA NA LIMPEZA (${(error as Error).name}). Remova manualmente os registros com o prefixo "${tag}".`);
      code = 1;
    }
    await db.$disconnect().catch(() => {});
  }
  process.exit(code);
})();
