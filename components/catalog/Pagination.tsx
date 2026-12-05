import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Paginação por links (rastreáveis). Preserva todos os filtros da URL. */
export function Pagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === totalPages || Math.abs(n - page) <= 1,
  );
  const base = "flex h-10 min-w-10 items-center justify-center rounded-md border px-3 text-sm font-semibold";
  return (
    <nav aria-label="Paginação" className="mt-8 flex items-center justify-center gap-1.5">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={`${base} border-line hover:bg-surface-muted`} aria-label="Página anterior">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : null}
      {pages.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - pages[i - 1] > 1 && <span aria-hidden="true">…</span>}
          <Link
            href={hrefFor(n)}
            aria-current={n === page ? "page" : undefined}
            aria-label={`Página ${n}`}
            className={`${base} ${n === page ? "border-brand bg-brand text-brand-foreground" : "border-line hover:bg-surface-muted"}`}
          >
            {n}
          </Link>
        </span>
      ))}
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={`${base} border-line hover:bg-surface-muted`} aria-label="Próxima página">
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : null}
    </nav>
  );
}
