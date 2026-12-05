import { Container } from "@/components/ui/Container";
import { siteConfig } from "@/data/site";

export function AboutSection() {
  return (
    <section aria-labelledby="sobre" className="mt-16 bg-surface-muted py-12">
      <Container className="grid gap-6 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 id="sobre" className="text-2xl font-extrabold">Sobre a {siteConfig.name}</h2>
          <p className="mt-3 text-ink-muted">
            Somos uma loja multimarcas: reunimos suplementos, produtos esportivos e itens de nutrição de fabricantes
            consolidados em um único catálogo, para você comparar e escolher com praticidade.
          </p>
          <p className="mt-3 text-ink-muted">
            Não fabricamos produtos próprios. Cada item exibido pertence ao seu fabricante, e as informações
            técnicas seguem os dados oficiais de cada marca.
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          {[
            ["Catálogo multimarcas", "Diferentes fabricantes lado a lado."],
            ["Busca e filtros", "Por marca, categoria, objetivo e preço."],
            ["Compra simples", "Carrinho salvo no seu navegador."],
          ].map(([title, text]) => (
            <li key={title} className="rounded-lg border border-line bg-surface p-4">
              <p className="font-bold">{title}</p>
              <p className="mt-1 text-sm text-ink-muted">{text}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
