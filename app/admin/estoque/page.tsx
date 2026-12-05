import type { Metadata } from "next";
import Link from "next/link";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryInventory, type InventoryFilter } from "@/lib/admin/queries";
import { LOW_STOCK_THRESHOLD } from "@/lib/admin/constants";
import { one, oneOf, pageOf, type SearchParams } from "@/lib/admin/params";
import { StockForm } from "@/components/admin/StockForm";
import { AdminPagination, AdminUnavailable, Badge, EmptyState, PageHeader } from "@/components/admin/ui";
import { stockStatusLabel } from "@/lib/admin/stock";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Estoque" };

const FILTERS = ["all", "in", "out", "low", "unknown"] as const;
const FILTER_LABELS: Record<InventoryFilter, string> = { all: "Todos", in: "Com estoque", out: "Sem estoque", low: `Estoque baixo (1 a ${LOW_STOCK_THRESHOLD})`, unknown: "Não informado" };
const tone = { unknown: "muted", out: "danger", low: "warn", ok: "ok" } as const;

export default async function AdminInventoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await loadUser("/admin/estoque", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  const sp = await searchParams;
  const q = one(sp.q)?.slice(0, 100) ?? "";
  const filter = oneOf<InventoryFilter>(sp.filtro, FILTERS, "all");
  const page = pageOf(sp.pg);
  let data;
  try {
    data = await queryInventory({ q, filter, page });
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  const filtered = Boolean(q || filter !== "all");

  return (
    <>
      <PageHeader title="Estoque" description="Quantidade por variante. Campo vazio = não informado (diferente de zero). Nunca negativo." />
      <form method="get" className="mb-4 grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-[2fr_1fr_auto]">
        <div><label htmlFor="q" className="sr-only">Buscar produto, SKU, sabor ou tamanho</label>
          <input id="q" name="q" defaultValue={q} maxLength={100} placeholder="Buscar produto, SKU, sabor ou tamanho" className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm" /></div>
        <div><label htmlFor="filtro" className="sr-only">Situação</label>
          <select id="filtro" name="filtro" defaultValue={filter} className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm">
            {FILTERS.map((f) => <option key={f} value={f}>{FILTER_LABELS[f]}</option>)}
          </select></div>
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses("primary", "flex-1")}>Filtrar</button>
          {filtered && <Link href="/admin/estoque" className={buttonClasses("outline")}>Limpar</Link>}
        </div>
      </form>

      <p className="mb-2 text-sm text-ink-muted">{data.total} variante(s)</p>
      {data.items.length === 0 ? (
        <EmptyState title="Nenhuma variante encontrada">{filtered ? "Ajuste ou limpe os filtros." : "Cadastre produtos para controlar o estoque."}</EmptyState>
      ) : (
        <div className="md:overflow-hidden md:rounded-lg md:border md:border-line md:bg-surface">
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_14rem_8rem] gap-3 border-b border-line bg-surface-muted px-3 py-2 text-xs font-bold uppercase tracking-wide text-ink-muted md:grid" aria-hidden="true">
            <span>Produto</span><span>Variante</span><span>SKU</span><span>Quantidade</span><span>Situação</span>
          </div>
          <ul className="space-y-3 md:space-y-0">
            {data.items.map((r) => {
              const variantLabel = [r.size, r.flavor].filter(Boolean).join(" · ") || "Variante única";
              return (
                <li key={r.variantId} className="grid gap-x-3 gap-y-1 rounded-lg border border-line bg-surface p-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_14rem_8rem] md:items-center md:rounded-none md:border-0 md:border-b md:px-3 md:py-2">
                  <div className="min-w-0">
                    <Link href={`/admin/produtos/${r.productId}`} className="block truncate font-semibold hover:underline">{r.productName}</Link>
                    {!r.productActive && <Badge tone="muted">Produto inativo</Badge>}
                  </div>
                  <p className="text-sm">{variantLabel}{!r.isActive && <span className="text-ink-muted"> (inativa)</span>}</p>
                  <p className="truncate text-xs text-ink-muted">{r.sku}</p>
                  <StockForm variantId={r.variantId} stock={r.stock} label={`${r.productName} ${variantLabel}`} />
                  <div><Badge tone={tone[r.status]}>{stockStatusLabel[r.status]}</Badge></div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <AdminPagination page={data.page} pageCount={data.pageCount} basePath="/admin/estoque" params={{ q, filtro: filter === "all" ? undefined : filter }} />
    </>
  );
}
