import type { Metadata } from "next";
import Link from "next/link";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryAdminProducts, queryBrandOptions, queryCategoryOptions, type AdminProductRow, type ProductSort, type ProductStatusFilter } from "@/lib/admin/queries";
import { one, oneOf, pageOf, type SearchParams } from "@/lib/admin/params";
import { ActionButton } from "@/components/admin/ActionButton";
import { ActiveBadge, AdminPagination, AdminUnavailable, Badge, EmptyState, formatMoney, PageHeader, StockBadge } from "@/components/admin/ui";
import { buttonClasses } from "@/components/ui/Button";
import { setProductActiveAction } from "@/lib/admin/actions";

export const metadata: Metadata = { title: "Produtos" };

const STATUS = ["all", "active", "inactive"] as const;
const SORTS = ["name", "recent", "order"] as const;
const sel = "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm";

function ProductRow({ p }: { p: AdminProductRow }) {
  const visible = p.isActive && p.brandActive && p.categoryActive && p.variantActive > 0;
  return (
    <li className="grid gap-x-3 gap-y-1 rounded-lg border border-line bg-surface p-3 lg:grid-cols-[3.5rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_6.5rem_7rem_auto] lg:items-center lg:rounded-none lg:border-0 lg:border-b lg:px-3 lg:py-2">
      <div className="h-14 w-14 overflow-hidden rounded border border-line bg-surface-muted">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- miniatura de URL arbitrária no painel
          <img src={p.image} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
        ) : (
          <span className="flex h-full items-center justify-center px-1 text-center text-[10px] text-ink-muted">sem imagem</span>
        )}
      </div>
      <div className="min-w-0">
        <Link href={`/admin/produtos/${p.id}`} className="block truncate font-semibold hover:underline">{p.name}</Link>
        <p className="truncate text-xs text-ink-muted">/{p.slug}</p>
        {p.isDemo && <Badge tone="info">Demonstrativo</Badge>}
      </div>
      <p className="truncate text-sm"><span className="text-xs text-ink-muted lg:hidden">Marca: </span>{p.brandName}{!p.brandActive && <span className="text-sale"> (inativa)</span>}</p>
      <p className="truncate text-sm"><span className="text-xs text-ink-muted lg:hidden">Categoria: </span>{p.categoryName}{!p.categoryActive && <span className="text-sale"> (inativa)</span>}</p>
      <p className="text-sm tabular-nums">
        <span className="text-xs text-ink-muted lg:hidden">Preço: </span>
        {p.salePrice !== null ? <><span className="font-semibold">{formatMoney(p.salePrice)}</span> <s className="text-xs text-ink-muted">{formatMoney(p.price)}</s></> : formatMoney(p.price)}
      </p>
      <p className="text-sm"><span className="text-xs text-ink-muted lg:hidden">Variantes: </span>{p.variantActive}{p.variantTotal !== p.variantActive && <span className="text-ink-muted"> de {p.variantTotal}</span>}</p>
      <div className="flex flex-wrap items-center gap-1">
        <StockBadge status={p.stock} />
        {p.stockTotal !== null && <span className="text-xs tabular-nums text-ink-muted">{p.stockTotal} un.</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        <ActiveBadge active={p.isActive} />
        {p.isActive && !visible && <Badge tone="warn">Oculto na loja</Badge>}
        <Link href={`/admin/produtos/${p.id}`} className={buttonClasses("outline", "px-3 py-1.5")}>Editar</Link>
        <ActionButton action={setProductActiveAction} fields={{ id: p.id, active: p.isActive ? "0" : "1" }}>{p.isActive ? "Desativar" : "Ativar"}</ActionButton>
      </div>
    </li>
  );
}

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await loadUser("/admin/produtos", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  const sp = await searchParams;
  const q = one(sp.q)?.slice(0, 100) ?? "";
  const brandId = one(sp.marca) ?? "";
  const categoryId = one(sp.categoria) ?? "";
  const status = oneOf<ProductStatusFilter>(sp.status, STATUS, "all");
  const sort = oneOf<ProductSort>(sp.ordem, SORTS, "name");
  const page = pageOf(sp.pg);

  let data, brands, categories;
  try {
    [data, brands, categories] = await Promise.all([
      queryAdminProducts({ q, brandId: brandId || undefined, categoryId: categoryId || undefined, status, sort, page }),
      queryBrandOptions(),
      queryCategoryOptions(),
    ]);
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  const filtered = Boolean(q || brandId || categoryId || status !== "all");

  return (
    <>
      <PageHeader title="Produtos" description={`${data.total} produto(s)${filtered ? " com os filtros aplicados" : ""}.`} actions={<Link href="/admin/produtos/novo" className={buttonClasses("primary")}>Novo produto</Link>} />

      {one(sp.excluido) === "1" && <p role="status" className="mb-4 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium">Produto excluído.</p>}

      <form method="get" className="mb-4 grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
        <div><label htmlFor="q" className="sr-only">Buscar por nome</label><input id="q" name="q" defaultValue={q} placeholder="Buscar por nome ou slug" maxLength={100} className={sel} /></div>
        <div><label htmlFor="marca" className="sr-only">Marca</label>
          <select id="marca" name="marca" defaultValue={brandId} className={sel}><option value="">Todas as marcas</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label htmlFor="categoria" className="sr-only">Categoria</label>
          <select id="categoria" name="categoria" defaultValue={categoryId} className={sel}><option value="">Todas as categorias</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label htmlFor="status" className="sr-only">Status</label>
          <select id="status" name="status" defaultValue={status} className={sel}><option value="all">Todos os status</option><option value="active">Ativos</option><option value="inactive">Inativos</option></select></div>
        <div><label htmlFor="ordem" className="sr-only">Ordenação</label>
          <select id="ordem" name="ordem" defaultValue={sort} className={sel}><option value="name">Nome (A–Z)</option><option value="recent">Alterados recentemente</option><option value="order">Ordem do catálogo</option></select></div>
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses("primary", "flex-1")}>Filtrar</button>
          {filtered && <Link href="/admin/produtos" className={buttonClasses("outline")}>Limpar</Link>}
        </div>
      </form>

      {data.items.length === 0 ? (
        <EmptyState title={filtered ? "Nenhum produto encontrado" : "Nenhum produto cadastrado"}>
          {filtered ? "Ajuste ou limpe os filtros." : <Link href="/admin/produtos/novo" className="font-semibold underline">Cadastre o primeiro produto</Link>}
        </EmptyState>
      ) : (
        <div className="lg:overflow-hidden lg:rounded-lg lg:border lg:border-line lg:bg-surface">
          <div className="hidden grid-cols-[3.5rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_6.5rem_7rem_auto] gap-3 border-b border-line bg-surface-muted px-3 py-2 text-xs font-bold uppercase tracking-wide text-ink-muted lg:grid" aria-hidden="true">
            <span>Imagem</span><span>Produto</span><span>Marca</span><span>Categoria</span><span>Preço</span><span>Variantes</span><span>Estoque</span><span className="text-right">Status / ações</span>
          </div>
          <ul className="space-y-3 lg:space-y-0">{data.items.map((p) => <ProductRow key={p.id} p={p} />)}</ul>
        </div>
      )}
      <AdminPagination page={data.page} pageCount={data.pageCount} basePath="/admin/produtos" params={{ q, marca: brandId, categoria: categoryId, status: status === "all" ? undefined : status, ordem: sort === "name" ? undefined : sort }} />
    </>
  );
}
