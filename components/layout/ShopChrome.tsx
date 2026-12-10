import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { TopBars } from "@/components/layout/TopBars";

/**
 * Moldura da loja pública (cabeçalho, conteúdo, rodapé). Usada pelo layout do grupo `app/(shop)` e pelo
 * `app/not-found.tsx` (que fica fora do grupo, então o layout do grupo não o envolve).
 * O painel administrativo (`app/admin`) NÃO usa esta moldura.
 */
export function ShopChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBars />
      <Header />
      <main id="conteudo" className="flex-1 bg-page pb-4">{children}</main>
      <Footer />
    </>
  );
}
