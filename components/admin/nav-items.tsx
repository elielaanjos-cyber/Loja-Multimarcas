import { Boxes, FileText, Image as ImageIcon, LayoutGrid, Layers, Package, Palette, RectangleHorizontal, Tag, type LucideIcon } from "lucide-react";

/** Itens do menu do painel (compartilhado pela barra lateral, pelo menu mobile e pelo título do cabeçalho). */
export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** `true` = só ativo na rota exata (a visão geral). */
  exact?: boolean;
}

export const adminNavItems: AdminNavItem[] = [
  { href: "/admin", label: "Visão geral", icon: LayoutGrid, exact: true },
  { href: "/admin/produtos", label: "Produtos", icon: Package },
  { href: "/admin/marcas", label: "Marcas", icon: Tag },
  { href: "/admin/categorias", label: "Categorias", icon: Layers },
  { href: "/admin/estoque", label: "Estoque", icon: Boxes },
  { href: "/admin/banners", label: "Banners", icon: RectangleHorizontal },
  { href: "/admin/aparencia", label: "Aparência e textos", icon: Palette },
  { href: "/admin/paginas", label: "Páginas", icon: FileText },
  { href: "/admin/imagens", label: "Imagens", icon: ImageIcon },
];

export const isNavActive = (item: AdminNavItem, pathname: string) =>
  item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

export function titleForPath(pathname: string): string {
  const match = adminNavItems.filter((i) => isNavActive(i, pathname)).sort((a, b) => b.href.length - a.href.length)[0];
  if (!match) return "Painel";
  if (pathname.endsWith("/novo")) return `${match.label} · Novo`;
  return match.label;
}
