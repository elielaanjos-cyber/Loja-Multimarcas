import { Container } from "@/components/ui/Container";
import { RetryButton } from "@/components/layout/RetryButton";

/** Estado exibido quando o banco está indisponível. Não é 404 e nunca mostra dados fictícios. */
export function CatalogUnavailable() {
  return (
    <Container className="py-20 text-center">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Não foi possível carregar esta página</h1>
      <p className="mx-auto mt-2 max-w-md text-ink-muted">
        Tivemos um problema temporário ao consultar o catálogo. Tente novamente em instantes.
      </p>
      <RetryButton />
    </Container>
  );
}
