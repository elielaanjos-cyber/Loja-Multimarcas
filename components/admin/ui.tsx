import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductStockStatus } from "@/lib/admin/stock";
import { stockStatusLabel } from "@/lib/admin/stock";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-extrabold sm:text-2xl">{title}</h2>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = "", title, description }: { children: React.ReactNode; className?: string; title?: string; description?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {title && <h3 className="text-base font-bold">{title}</h3>}
      {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

type Tone = "ok" | "muted" | "warn" | "danger" | "info";
const tones: Record<Tone, string> = {
  ok: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  muted: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  warn: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-accent-soft text-sale ring-red-200",
  info: "bg-sky-50 text-sky-800 ring-sky-200",
};

export function Badge({ tone = "muted", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>{children}</span>;
}

export const ActiveBadge = ({ active }: { active: boolean }) => <Badge tone={active ? "ok" : "muted"}>{active ? "Ativo" : "Inativo"}</Badge>;

const stockTone: Record<ProductStockStatus, Tone> = { none: "danger", out: "danger", low: "warn", unknown: "muted", ok: "ok" };
export function StockBadge({ status }: { status: ProductStockStatus }) {
  return <Badge tone={stockTone[status]}>{status === "none" ? "Sem variante ativa" : stockStatusLabel[status]}</Badge>;
}

export function StatCard({ label, value, hint, tone }: { label: string; value: number; hint?: string; tone?: "warn" | "danger" }) {
  const accent = tone === "danger" ? "text-sale" : tone === "warn" ? "text-amber-700" : "text-ink";
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <p className="text-sm font-semibold text-ink-muted">{label}</p>
      <p className={`mt-1 text-3xl font-extrabold tabular-nums ${accent}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface p-8 text-center">
      <p className="font-bold">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-muted">{children}</div>}
    </div>
  );
}

export function AdminUnavailable() {
  return (
    <div role="alert" className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
      <h2 className="text-lg font-extrabold">Não foi possível carregar os dados agora</h2>
      <p className="mt-2 text-sm text-ink-muted">Verifique se o banco de dados está no ar e tente novamente em instantes.</p>
    </div>
  );
}

/** Paginação por links (preserva os filtros da URL). Parâmetro de página: `pg`. */
export function AdminPagination({ page, pageCount, basePath, params }: { page: number; pageCount: number; basePath: string; params: Record<string, string | undefined> }) {
  if (pageCount <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    if (p > 1) q.set("pg", String(p));
    const qs = q.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const cls = "inline-flex h-9 items-center gap-1 rounded-md border border-line bg-surface px-3 text-sm font-semibold hover:bg-surface-muted";
  return (
    <nav aria-label="Paginação" className="mt-4 flex items-center justify-between gap-3">
      <p className="text-sm text-ink-muted">Página {page} de {pageCount}</p>
      <div className="flex gap-2">
        {page > 1 ? <Link href={href(page - 1)} className={cls}><ChevronLeft className="h-4 w-4" aria-hidden="true" />Anterior</Link> : null}
        {page < pageCount ? <Link href={href(page + 1)} className={cls}>Próxima<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link> : null}
      </div>
    </nav>
  );
}

export const formatMoney = (n: number | null) => (n === null ? "—" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n));
/** Valor para `<input>`: 129.9 -> "129,90". */
export const moneyInput = (n: number | null | undefined) => (n === null || n === undefined ? "" : n.toFixed(2).replace(".", ","));
