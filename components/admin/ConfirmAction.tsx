"use client";
import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import type { FormState } from "@/lib/auth/action-state";
import { AdminSubmit } from "@/components/admin/fields";

/**
 * Botão de exclusão em dois passos (sem janela do navegador): "Excluir" → "Tem certeza? Sim, excluir / Cancelar".
 * `fields` vão como campos ocultos; a mensagem do servidor aparece logo abaixo.
 */
export function ConfirmAction({
  action,
  fields,
  label = "Excluir",
  question = "Excluir definitivamente? Não dá para desfazer.",
  className = "",
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  label?: string;
  question?: string;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, {} as FormState);
  const [asking, setAsking] = useState(false);
  return (
    <div className={`inline-block ${className}`}>
      {asking ? (
        <form action={formAction} className="flex flex-wrap items-center gap-2 rounded-md bg-accent-soft p-2">
          {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <span className="text-xs font-semibold text-sale">{question}</span>
          <AdminSubmit pendingLabel="Excluindo…" className="!bg-sale px-3 py-1.5 text-white">Sim, excluir</AdminSubmit>
          <button type="button" onClick={() => setAsking(false)} className="rounded-md px-2 py-1.5 text-sm font-semibold hover:bg-white">Cancelar</button>
        </form>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-sale hover:bg-accent-soft">
          <Trash2 className="h-4 w-4" aria-hidden="true" />{label}
        </button>
      )}
      {state.message && <p role={state.ok ? "status" : "alert"} className={`mt-1 max-w-xs text-xs ${state.ok ? "text-ink-muted" : "text-sale"}`}>{state.message}</p>}
    </div>
  );
}
