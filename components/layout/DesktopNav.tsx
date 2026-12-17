import Link from "next/link";
import { ChevronDown, Menu } from "lucide-react";
import { Container } from "@/components/ui/Container";

export interface NavCategory {
  slug: string;
  name: string;
  products: { slug: string; name: string; brand: string }[];
}
interface Item {
  slug: string;
  name: string;
}

const linkCls =
  "block whitespace-nowrap border-b-2 border-transparent px-2 py-3 text-[12px] font-semibold uppercase tracking-wide hover:border-brand hover:text-brand focus-visible:text-brand group-hover:border-brand group-hover:text-brand xl:px-2.5 xl:text-[13px]";

function Dropdown({ children, align = "left", className = "min-w-64" }: { children: React.ReactNode; align?: "left" | "right"; className?: string }) {
  // Visível por hover OU foco (teclado) sem JavaScript.
  return (
    <div
      className={`invisible absolute top-full z-50 ${className} rounded-b-lg border-t-2 border-brand bg-surface p-4 text-ink opacity-0 shadow-xl group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${align === "right" ? "right-0" : "left-0"}`}
    >
      {children}
    </div>
  );
}

const panelLink = "block rounded px-2 py-1.5 text-sm hover:bg-surface-muted hover:text-accent";
function ProductLink({ p }: { p: { slug: string; name: string; brand: string } }) {
  return (
    <Link href={`/products/${p.slug}`} className={panelLink}>
      {p.name}
      <span className="block text-xs text-ink-muted">{p.brand}</span>
    </Link>
  );
}

const seeAll = "mt-2 block border-t border-line px-2 pt-3 text-sm font-bold text-accent hover:underline";

export function DesktopNav({ categories, brands, goals }: { categories: NavCategory[]; brands: Item[]; goals: Item[] }) {
  return (
    <nav aria-label="Navegação principal" className="hidden border-b border-line bg-surface text-ink lg:block">
      <Container>
        <ul className="flex items-center">
          <li className="group relative">
            <Link href="/products" className={`${linkCls} flex items-center gap-2 pr-4 font-extrabold`}>
              <Menu className="h-5 w-5" aria-hidden="true" />
              Categorias
              <ChevronDown className="h-4 w-4 transition-transform group-hover:rotate-180" aria-hidden="true" />
            </Link>
            <Dropdown className="w-[56rem] max-w-[calc(100vw-4rem)]">
              <ul className="grid grid-cols-3 gap-x-6 gap-y-5 xl:grid-cols-4">
                {categories.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/categories/${c.slug}`} className="block px-2 pb-1 text-sm font-extrabold uppercase tracking-wide hover:text-accent">
                      {c.name}
                    </Link>
                    <ul>
                      {c.products.slice(0, 4).map((p) => (
                        <li key={p.slug}>
                          <ProductLink p={p} />
                        </li>
                      ))}
                    </ul>
                    <Link href={`/categories/${c.slug}`} className="block px-2 pt-1 text-sm font-bold text-accent hover:underline">
                      + Ver tudo
                    </Link>
                  </li>
                ))}
              </ul>
            </Dropdown>
          </li>
          {categories.slice(0, 5).map((c, i) => (
            <li key={c.slug} className={`group relative ${i >= 3 ? "hidden xl:block" : ""}`}>
              <Link href={`/categories/${c.slug}`} className={linkCls}>
                {c.name}
              </Link>
              <Dropdown>
                {c.products.length > 0 && <p className="px-2 pb-1 text-xs font-bold uppercase tracking-wide text-ink-muted">Em destaque</p>}
                <ul>
                  {c.products.map((p) => (
                    <li key={p.slug}>
                      <ProductLink p={p} />
                    </li>
                  ))}
                </ul>
                <Link href={`/categories/${c.slug}`} className={seeAll}>
                  + Ver tudo em {c.name}
                </Link>
              </Dropdown>
            </li>
          ))}
          {brands.length > 0 && (
            <li className="group relative">
              <Link href="/products" className={linkCls}>
                Marcas
              </Link>
              <Dropdown>
                <ul>
                  {brands.map((b) => (
                    <li key={b.slug}>
                      <Link href={`/brands/${b.slug}`} className={panelLink}>
                        {b.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Dropdown>
            </li>
          )}
          {goals.length > 0 && (
            <li className="group relative">
              <Link href="/products" className={linkCls}>
                Objetivos
              </Link>
              <Dropdown>
                <ul>
                  {goals.map((g) => (
                    <li key={g.slug}>
                      <Link href={`/products?goal=${g.slug}`} className={panelLink}>
                        {g.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Dropdown>
            </li>
          )}
          <li>
            <Link href="/products?best=1" className={linkCls}>
              Mais vendidos
            </Link>
          </li>
          <li className="ml-auto">
            <Link href="/products?sale=1" className={`${linkCls} font-extrabold text-sale hover:border-sale hover:text-sale`}>
              Ofertas
            </Link>
          </li>
        </ul>
      </Container>
    </nav>
  );
}
