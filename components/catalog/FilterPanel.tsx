"use client";
import { productSizeLabels, type CatalogFilters } from "@/lib/catalog-filters";
import type { Brand, Category, Goal, Product } from "@/types/product";

export type MultiKey = "brand" | "category" | "goal" | "flavor" | "size";

interface Props {
  products: Product[];
  brands: Brand[];
  categories: Category[];
  goals: Goal[];
  filters: CatalogFilters;
  onToggle: (key: MultiKey, value: string) => void;
  onFlag: (key: "sale" | "best", on: boolean) => void;
  onPrice: (min: string, max: string) => void;
}

interface Item {
  slug: string;
  name: string;
  count: number;
}

/** "900 g" / "1,8 kg" -> gramas, para ordenar tamanhos de forma natural. */
function toGrams(label: string): number {
  const m = label.match(/([\d.,]+)\s*(kg|g)\b/i);
  if (!m) return Number.POSITIVE_INFINITY;
  const n = Number(m[1].replace(".", "").replace(",", "."));
  return m[2].toLowerCase() === "kg" ? n * 1000 : n;
}

function Group({
  legend,
  name,
  items,
  selected,
  onToggle,
  defaultOpen = true,
}: {
  legend: string;
  name: MultiKey;
  items: Item[];
  selected: string[];
  onToggle: Props["onToggle"];
  defaultOpen?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <details open={defaultOpen || selected.length > 0} className="group border-b border-line pb-3">
      <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-sm font-bold [&::-webkit-details-marker]:hidden">
        {legend}
        <span aria-hidden="true" className="text-lg leading-none transition-transform group-open:rotate-45">+</span>
      </summary>
      <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {items.map((i) => (
          <li key={i.slug}>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={selected.includes(i.slug)} onChange={() => onToggle(name, i.slug)} className="h-4 w-4 accent-red-700" />
              <span className="flex-1">{i.name}</span>
              <span className="text-xs text-ink-muted">{i.count}</span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function FilterPanel({ products, brands, categories, goals, filters, onToggle, onFlag, onPrice }: Props) {
  const withCount = <T extends { slug: string; name: string }>(list: T[], pred: (p: Product, s: string) => boolean): Item[] =>
    list.map((i) => ({ slug: i.slug, name: i.name, count: products.filter((p) => pred(p, i.slug)).length })).filter((i) => i.count > 0);

  const tally = (values: (p: Product) => string[]): Item[] => {
    const map = new Map<string, number>();
    for (const p of products) for (const v of new Set(values(p))) map.set(v, (map.get(v) ?? 0) + 1);
    return [...map.entries()].map(([v, count]) => ({ slug: v, name: v, count }));
  };
  const flavors = tally((p) => p.flavors).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const sizes = tally(productSizeLabels).sort((a, b) => toGrams(a.name) - toGrams(b.name) || a.name.localeCompare(b.name, "pt-BR"));

  return (
    <div className="space-y-3">
      <Group legend="Categoria" name="category" items={withCount(categories, (p, s) => p.categorySlug === s)} selected={filters.categories} onToggle={onToggle} />
      <Group legend="Marca" name="brand" items={withCount(brands, (p, s) => p.brandSlug === s)} selected={filters.brands} onToggle={onToggle} />
      <Group legend="Objetivo" name="goal" items={withCount(goals, (p, s) => p.goals.includes(s))} selected={filters.goals} onToggle={onToggle} />
      <Group legend="Sabor" name="flavor" items={flavors} selected={filters.flavors} onToggle={onToggle} defaultOpen={false} />
      <Group legend="Tamanho / peso" name="size" items={sizes} selected={filters.sizes} onToggle={onToggle} defaultOpen={false} />

      <fieldset className="border-b border-line pb-3">
        <legend className="mb-2 text-sm font-bold">Destaques</legend>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={filters.onSale} onChange={(e) => onFlag("sale", e.target.checked)} className="h-4 w-4 accent-red-700" />
          Somente em promoção
        </label>
        <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={filters.bestSeller} onChange={(e) => onFlag("best", e.target.checked)} className="h-4 w-4 accent-red-700" />
          Somente mais vendidos
        </label>
      </fieldset>

      <form
        key={`${filters.min ?? ""}-${filters.max ?? ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          onPrice(String(data.get("min") ?? "").trim(), String(data.get("max") ?? "").trim());
        }}
      >
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Faixa de preço (R$)</legend>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="preco-min">Preço mínimo</label>
            <input id="preco-min" name="min" type="number" min={0} step="1" inputMode="decimal" placeholder="Mín." defaultValue={filters.min} className="w-full rounded-md border border-line px-2 py-2 text-sm" />
            <span aria-hidden="true">–</span>
            <label className="sr-only" htmlFor="preco-max">Preço máximo</label>
            <input id="preco-max" name="max" type="number" min={0} step="1" inputMode="decimal" placeholder="Máx." defaultValue={filters.max} className="w-full rounded-md border border-line px-2 py-2 text-sm" />
          </div>
          <button type="submit" className="mt-2 w-full rounded-md bg-brand py-2 text-sm font-semibold text-brand-foreground hover:bg-zinc-800">
            Aplicar
          </button>
        </fieldset>
      </form>
    </div>
  );
}
