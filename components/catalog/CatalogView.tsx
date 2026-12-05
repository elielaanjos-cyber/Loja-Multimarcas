"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { PAGE_SIZE, filterProducts, parseFilters, sortOptions, sortProducts } from "@/lib/catalog-filters";
import { formatBRL } from "@/lib/format";
import { ProductGrid } from "@/components/product/ProductGrid";
import { FilterPanel, type MultiKey } from "@/components/catalog/FilterPanel";
import { Pagination } from "@/components/catalog/Pagination";
import type { Brand, Category, Goal, Product } from "@/types/product";

interface Props {
  products: Product[];
  brands: Brand[];
  categories: Category[];
  goals: Goal[];
  title: string;
  description?: string;
  fixedCategory?: string;
  fixedBrand?: string;
}

export function CatalogView({ products, brands, categories, goals, title, description, fixedCategory, fixedBrand }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);

  // Painel de filtros em tela cheia no mobile: Esc fecha e a página de trás não rola.
  useEffect(() => {
    if (!filtersOpen) return;
    const mobile = window.matchMedia("(max-width: 1023px)").matches;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFiltersOpen(false);
    document.addEventListener("keydown", onKey);
    if (mobile) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [filtersOpen]);
  const scoped = useMemo(
    () =>
      products.filter(
        (p) => (!fixedCategory || p.categorySlug === fixedCategory) && (!fixedBrand || p.brandSlug === fixedBrand),
      ),
    [products, fixedCategory, fixedBrand],
  );
  const results = useMemo(() => sortProducts(filterProducts(scoped, filters), filters), [scoped, filters]);

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const pageItems = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function hrefForPage(n: number) {
    const next = new URLSearchParams(searchParams.toString());
    if (n <= 1) next.delete("pg");
    else next.set("pg", String(n));
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  /** Qualquer mudança de filtro/ordenação volta para a página 1. */
  function update(mutate: (p: URLSearchParams) => void) {
    const next = new URLSearchParams(searchParams.toString());
    mutate(next);
    next.delete("pg");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function toggleMulti(key: MultiKey, value: string) {
    update((p) => {
      const current = p.getAll(key);
      p.delete(key);
      (current.includes(value) ? current.filter((v) => v !== value) : [...current, value]).forEach((v) => p.append(key, v));
    });
  }

  const nameOf = {
    brand: (s: string) => brands.find((b) => b.slug === s)?.name ?? s,
    category: (s: string) => categories.find((c) => c.slug === s)?.name ?? s,
    goal: (s: string) => goals.find((g) => g.slug === s)?.name ?? s,
  };

  const chips: { label: string; remove: () => void }[] = [
    ...(filters.q ? [{ label: `Busca: ${filters.q}`, remove: () => update((p) => p.delete("q")) }] : []),
    ...filters.brands.map((b) => ({ label: nameOf.brand(b), remove: () => toggleMulti("brand", b) })),
    ...filters.categories.map((c) => ({ label: nameOf.category(c), remove: () => toggleMulti("category", c) })),
    ...filters.goals.map((g) => ({ label: nameOf.goal(g), remove: () => toggleMulti("goal", g) })),
    ...filters.flavors.map((f) => ({ label: `Sabor: ${f}`, remove: () => toggleMulti("flavor", f) })),
    ...filters.sizes.map((z) => ({ label: `Tamanho: ${z}`, remove: () => toggleMulti("size", z) })),
    ...(filters.onSale ? [{ label: "Em promoção", remove: () => update((p) => p.delete("sale")) }] : []),
    ...(filters.bestSeller ? [{ label: "Mais vendidos", remove: () => update((p) => p.delete("best")) }] : []),
    ...(filters.min !== undefined || filters.max !== undefined
      ? [{
          label: `Preço: ${filters.min !== undefined ? formatBRL(filters.min) : "—"} a ${filters.max !== undefined ? formatBRL(filters.max) : "—"}`,
          remove: () => update((p) => { p.delete("min"); p.delete("max"); }),
        }]
      : []),
  ];

  const scoped_ = !fixedCategory && !fixedBrand;
  const heading =
    filters.q && scoped_
      ? `Resultados para “${filters.q}”`
      : scoped_ && filters.bestSeller && !filters.onSale
        ? "Mais vendidos"
        : scoped_ && filters.onSale && !filters.bestSeller
          ? "Ofertas e promoções"
          : title;

  return (
    <div className="py-8">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{heading}</h1>
      {description && <p className="mt-1 max-w-2xl text-ink-muted">{description}</p>}

      <div className="mt-6 grid gap-8 lg:grid-cols-[16rem_1fr]">
        <aside aria-label="Filtros">
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            aria-controls="painel-filtros"
            className="flex w-full items-center justify-center gap-2 rounded-md border border-line px-4 py-2.5 text-sm font-semibold lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filtros {chips.length > 0 && `(${chips.length})`}
          </button>
          <div
            id="painel-filtros"
            className={`${filtersOpen ? "fixed inset-0 z-[55] flex flex-col overflow-y-auto bg-surface" : "hidden"} lg:static lg:z-auto lg:block lg:overflow-visible lg:bg-transparent`}
          >
            <div className="flex items-center justify-between border-b border-line p-4 lg:hidden">
              <h2 className="text-lg font-extrabold">Filtros</h2>
              <button type="button" onClick={() => setFiltersOpen(false)} className="rounded-md p-2 hover:bg-surface-muted">
                <X className="h-5 w-5" aria-hidden="true" />
                <span className="sr-only">Fechar filtros</span>
              </button>
            </div>
            <div className="flex-1 p-4 lg:p-0">
            <FilterPanel
              products={scoped}
              brands={fixedBrand ? [] : brands}
              categories={fixedCategory ? [] : categories}
              goals={goals}
              filters={filters}
              onToggle={toggleMulti}
              onFlag={(key, on) => update((p) => (on ? p.set(key, "1") : p.delete(key)))}
              onPrice={(min, max) =>
                update((p) => {
                  if (min) p.set("min", min);
                  else p.delete("min");
                  if (max) p.set("max", max);
                  else p.delete("max");
                })
              }
            />
            </div>
            <div className="sticky bottom-0 border-t border-line bg-surface p-4 lg:hidden">
              <button type="button" onClick={() => setFiltersOpen(false)} className="w-full rounded-md bg-brand py-3 text-sm font-bold uppercase tracking-wide text-brand-foreground">
                Ver {results.length} {results.length === 1 ? "produto" : "produtos"}
              </button>
            </div>
          </div>
        </aside>

        <section aria-label="Resultados">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted" role="status">
              {results.length} {results.length === 1 ? "produto encontrado" : "produtos encontrados"}
              {totalPages > 1 && ` · exibindo ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, results.length)}`}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="ordenar" className="text-sm font-medium">Ordenar por</label>
              <select
                id="ordenar"
                value={filters.sort}
                onChange={(e) => update((p) => (e.target.value === "relevance" ? p.delete("sort") : p.set("sort", e.target.value)))}
                className="rounded-md border border-line bg-surface px-3 py-2 text-sm"
              >
                {sortOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          {chips.length > 0 && (
            <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Filtros ativos">
              {chips.map((c) => (
                <li key={c.label}>
                  <button type="button" onClick={c.remove} className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-3 py-1 text-xs font-medium hover:bg-line">
                    {c.label}
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span className="sr-only">Remover filtro</span>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => router.replace(pathname, { scroll: false })} className="text-xs font-semibold text-accent underline">
                  Limpar tudo
                </button>
              </li>
            </ul>
          )}

          <div className="mt-5">
            {results.length > 0 ? (
              <>
                <ProductGrid products={pageItems} />
                <Pagination page={page} totalPages={totalPages} hrefFor={hrefForPage} />
              </>
            ) : (
              <div className="rounded-lg border border-dashed border-line p-10 text-center">
                <p className="font-bold">Nenhum produto encontrado</p>
                <p className="mt-1 text-sm text-ink-muted">Tente remover algum filtro ou buscar por outro termo.</p>
                <Link href="/products" className="mt-4 inline-block text-sm font-semibold text-accent underline">Ver todo o catálogo</Link>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
