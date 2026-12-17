"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import type { Brand, Category, Goal } from "@/types/product";

export function MobileMenu({ categories, brands, goals }: { categories: Category[]; brands: Brand[]; goals: Goal[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const close = () => setOpen(false);
  const link = "block rounded-md px-3 py-2.5 text-sm font-medium hover:bg-surface-muted";
  const title = "px-3 pb-1 pt-4 text-xs font-bold uppercase tracking-wide text-ink-muted";

  return (
    <div className="lg:hidden">
      <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="menu-mobile" className="rounded-md p-2 hover:bg-white/10">
        <Menu className="h-6 w-6" aria-hidden="true" />
        <span className="sr-only">Abrir menu</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex text-ink">
          <div className="absolute inset-0 bg-black/50" onClick={close} aria-hidden="true" />
          <div id="menu-mobile" role="dialog" aria-modal="true" aria-label="Menu principal" className="relative h-full w-80 max-w-[85vw] overflow-y-auto bg-surface p-4 shadow-xl">
            <button type="button" onClick={close} className="mb-2 ml-auto block rounded-md p-2 hover:bg-surface-muted">
              <X className="h-6 w-6" aria-hidden="true" />
              <span className="sr-only">Fechar menu</span>
            </button>
            <ul>
              <li>
                <Link href="/products?sale=1" onClick={close} className={`${link} bg-sale font-bold text-white hover:opacity-90`}>
                  Ofertas
                </Link>
              </li>
              <li>
                <Link href="/products?best=1" onClick={close} className={`${link} font-bold`}>
                  Mais vendidos
                </Link>
              </li>
              <li>
                <Link href="/account" onClick={close} className={`${link} font-bold`}>
                  Minha conta
                </Link>
              </li>
            </ul>
            <p className={title}>Categorias</p>
            <ul>
              {categories.map((c) => (
                <li key={c.slug}>
                  <Link href={`/categories/${c.slug}`} onClick={close} className={link}>
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
            <p className={title}>Objetivos</p>
            <ul>
              {goals.map((g) => (
                <li key={g.slug}>
                  <Link href={`/products?goal=${g.slug}`} onClick={close} className={link}>
                    {g.name}
                  </Link>
                </li>
              ))}
            </ul>
            <p className={title}>Marcas</p>
            <ul>
              {brands.map((b) => (
                <li key={b.slug}>
                  <Link href={`/brands/${b.slug}`} onClick={close} className={link}>
                    {b.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
