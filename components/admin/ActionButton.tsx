"use client";
import { useActionState } from "react";
import type { FormState } from "@/lib/auth/action-state";
import { AdminSubmit } from "@/components/admin/fields";

/** Botão de uma Server Action simples (ativar/desativar). `fields` vão como campos ocultos; o resultado aparece abaixo do botão. */
export function ActionButton({
  action,
  fields,
  children,
  variant = "outline",
  className = "",
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  children: React.ReactNode;
  variant?: "primary" | "outline";
  className?: string;
}) {
  const [state, formAction] = useActionState(action, {} as FormState);
  return (
    <form action={formAction} className="inline-block">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <AdminSubmit variant={variant} pendingLabel="Aguarde…" className={`px-3 py-1.5 ${className}`}>{children}</AdminSubmit>
      {state.message && <p role={state.ok ? "status" : "alert"} className={`mt-1 max-w-xs text-xs ${state.ok ? "text-ink-muted" : "text-sale"}`}>{state.message}</p>}
    </form>
  );
}
