"use client";
import { buttonClasses } from "@/components/ui/Button";

/** Falha inesperada no painel (nunca mostra detalhes do banco em produção). */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
      <h1 className="text-xl font-extrabold">Não foi possível carregar esta tela</h1>
      <p className="mt-2 text-sm text-ink-muted">Ocorreu um problema temporário. Tente novamente em instantes.</p>
      {process.env.NODE_ENV !== "production" && <p className="mt-3 rounded-md bg-surface-muted p-2 text-left text-xs text-ink-muted"><strong>Diagnóstico (desenvolvimento):</strong> {error.message}</p>}
      {error.digest && <p className="mt-2 text-xs text-ink-muted">Código: {error.digest}</p>}
      <button type="button" onClick={reset} className={buttonClasses("primary", "mt-5")}>Tentar novamente</button>
    </div>
  );
}
