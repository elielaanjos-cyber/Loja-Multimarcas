"use client";
import { useFormStatus } from "react-dom";
import { buttonClasses } from "@/components/ui/Button";
import type { FormState } from "@/lib/auth/action-state";

export function SubmitButton({ children, pendingLabel = "Aguarde…" }: { children: React.ReactNode; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClasses("primary", "w-full py-3 uppercase tracking-wide")}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state.message) return null;
  return state.ok ? (
    <p role="status" className="rounded-md border border-line bg-surface-muted px-3 py-2 text-sm font-medium">{state.message}</p>
  ) : (
    <p role="alert" className="rounded-md border border-sale bg-accent-soft px-3 py-2 text-sm font-medium text-sale">{state.message}</p>
  );
}

export const err = (state: FormState, name: string) => state.fieldErrors?.[name]?.[0];
