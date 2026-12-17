export function CatalogSkeleton() {
  return (
    <div className="py-8" aria-busy="true" aria-live="polite">
      <div className="h-8 w-64 animate-pulse rounded bg-surface-muted" />
      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-72 animate-pulse rounded-lg bg-surface-muted" />
        ))}
      </div>
      <span className="sr-only">Carregando produtos…</span>
    </div>
  );
}
