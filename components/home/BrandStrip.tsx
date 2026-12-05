import Link from "next/link";
import type { Brand } from "@/types/product";

export function BrandStrip({ brands }: { brands: Brand[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {brands.map((b) => (
        <li key={b.slug}>
          <Link
            href={`/brands/${b.slug}`}
            className="flex h-16 items-center justify-center rounded-lg border border-line px-3 text-center text-sm font-bold uppercase tracking-wide text-ink-muted transition-colors hover:border-accent hover:text-accent"
          >
            {b.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
