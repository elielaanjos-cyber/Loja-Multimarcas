import { ShopChrome } from "@/components/layout/ShopChrome";

/** Loja pública: cabeçalho e rodapé. Grupo de rotas (não altera nenhuma URL). */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return <ShopChrome>{children}</ShopChrome>;
}
