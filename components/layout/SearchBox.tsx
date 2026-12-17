"use client";
import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { formatBRL, normalizeText } from "@/lib/format";

export interface SearchSuggestion {
  slug: string;
  name: string;
  brand: string;
  price: number;
}
interface QuickLink {
  slug: string;
  name: string;
}

/**
 * Busca com sugestões. O <form> é um GET puro (funciona sem JS). As sugestões usam uma lista enxuta
 * enviada pelo servidor; com um catálogo grande, troque por um endpoint de busca.
 */
export function SearchBox({
  id,
  className = "",
  suggestions,
  categories,
  brands,
}: {
  id: string;
  className?: string;
  suggestions: SearchSuggestion[];
  categories: QuickLink[];
  brands: QuickLink[];
}) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const results = useMemo(() => {
    const tokens = normalizeText(q).split(/\s+/).filter(Boolean);
    if (q.trim().length < 2) return [];
    return suggestions
      .filter((s) => tokens.every((t) => normalizeText(`${s.name} ${s.brand}`).includes(t)))
      .slice(0, 6);
  }, [q, suggestions]);

  const typing = q.trim().length >= 2;
  const options = [
    ...results.map((r) => ({ href: `/products/${r.slug}`, key: r.slug })),
    ...(typing ? [{ href: `/products?q=${encodeURIComponent(q.trim())}`, key: "__all" }] : []),
  ];
  const showPanel = open && (typing || categories.length > 0);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") return setOpen(false);
    if (!options.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (e.key === "ArrowDown" ? (i + 1) % options.length : (i - 1 + options.length) % options.length));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      setOpen(false);
      router.push(options[active].href);
    }
  }

  return (
    <div
      className={`relative text-ink ${className}`}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <form action="/products" method="get" role="search" className="flex rounded-full bg-surface shadow-sm focus-within:ring-2 focus-within:ring-white/70">
        <label htmlFor={id} className="sr-only">
          Buscar produtos
        </label>
        <input
          id={id}
          name="q"
          type="search"
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          placeholder="Encontre o suplemento ideal"
          className="min-w-0 flex-1 rounded-l-full bg-transparent py-2.5 pl-5 pr-2 text-sm placeholder:text-ink-muted focus:outline-none"
        />
        <button type="submit" className="rounded-r-full px-4 text-ink hover:text-brand" aria-label="Buscar">
          <Search className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>

      {showPanel && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-lg border border-line bg-surface shadow-xl">
          {typing ? (
            <ul id={listId} role="listbox" aria-label="Sugestões de busca">
              {results.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">Nenhum produto encontrado para “{q.trim()}”.</li>}
              {results.map((r, i) => (
                <li key={r.slug} role="presentation">
                  <Link
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={active === i}
                    href={`/products/${r.slug}`}
                    onClick={() => setOpen(false)}
                    className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-surface-muted ${active === i ? "bg-surface-muted" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.name}</span>
                      <span className="block text-xs text-ink-muted">{r.brand}</span>
                    </span>
                    <span className="shrink-0 font-semibold">{formatBRL(r.price)}</span>
                  </Link>
                </li>
              ))}
              <li role="presentation">
                <Link
                  id={`${listId}-${results.length}`}
                  role="option"
                  aria-selected={active === results.length}
                  href={`/products?q=${encodeURIComponent(q.trim())}`}
                  onClick={() => setOpen(false)}
                  className={`block border-t border-line px-4 py-2.5 text-sm font-semibold text-accent hover:bg-surface-muted ${active === results.length ? "bg-surface-muted" : ""}`}
                >
                  Ver todos os resultados para “{q.trim()}”
                </Link>
              </li>
            </ul>
          ) : (
            <div id={listId} className="p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-muted">Buscas rápidas</p>
              <ul className="flex flex-wrap gap-2">
                {[...categories.map((c) => ({ ...c, href: `/categories/${c.slug}` })), ...brands.map((b) => ({ ...b, href: `/brands/${b.slug}` }))].map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} onClick={() => setOpen(false)} className="block rounded-full border border-line px-3 py-1 text-xs font-medium hover:border-brand">
                      {l.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
