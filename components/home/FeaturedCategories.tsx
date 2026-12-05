import Link from "next/link";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import type { Category } from "@/types/product";

export function FeaturedCategories({ categories }: { categories: Category[] }) {
  return (
    <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-7">
      {categories.map((c) => (
        <li key={c.slug} className="w-28 shrink-0 snap-start sm:w-auto">
          <Link
            href={`/categories/${c.slug}`}
            className="flex h-full flex-col items-center gap-2 rounded-lg border border-line p-3 text-center text-sm font-semibold transition-colors hover:border-accent hover:bg-accent-soft"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
              <CategoryIcon name={c.icon} className="h-7 w-7 text-ink" />
            </span>
            {c.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
