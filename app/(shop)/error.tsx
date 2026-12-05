"use client";
import { Container } from "@/components/ui/Container";
import { buttonClasses } from "@/components/ui/Button";

/** Falhas inesperadas (ex.: banco indisponível). Não é 404 e nunca mostra dados fictícios. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Container className="py-20 text-center">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Não foi possível carregar esta página</h1>
      <p className="mx-auto mt-2 max-w-md text-ink-muted">
        Tivemos um problema temporário ao consultar o catálogo. Tente novamente em instantes.
      </p>
      {process.env.NODE_ENV !== "production" && (
        <p className="mx-auto mt-4 max-w-xl rounded-md bg-surface-muted p-3 text-left text-xs text-ink-muted">
          <strong>Diagnóstico (somente desenvolvimento):</strong> {error.message}
        </p>
      )}
      {error.digest && <p className="mt-3 text-xs text-ink-muted">Código: {error.digest}</p>}
      <button type="button" onClick={reset} className={buttonClasses("primary", "mt-6")}>
        Tentar novamente
      </button>
    </Container>
  );
}
