"use client";
import { useActionState } from "react";
import { Field } from "@/components/auth/Field";
import { FormMessage, SubmitButton, err } from "@/components/auth/FormParts";
import { confirmTotpAction, disableTotpAction } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/action-state";

const empty: FormState = {};

/** Confirma a ativação: senha atual + primeiro código do app. Mostra os códigos de recuperação uma única vez. */
export function ConfirmTotpForm() {
  const [s, action] = useActionState(confirmTotpAction, empty);
  if (s.ok && s.recoveryCodes) {
    return (
      <div className="space-y-4">
        <FormMessage state={s} />
        <div className="rounded-lg border-2 border-amber-400 bg-amber-50 p-4">
          <p className="font-bold">Guarde estes códigos de recuperação agora</p>
          <p className="mt-1 text-sm">
            Se perder o celular, cada código abaixo permite entrar UMA vez no lugar do código do app. Eles não serão mostrados de novo:
            anote em papel ou salve no seu gerenciador de senhas.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5">
            {s.recoveryCodes.map((c) => <li key={c} className="rounded bg-white px-2 py-1 text-center">{c}</li>)}
          </ul>
        </div>
        <a href="/account/seguranca" className="inline-block text-sm font-semibold text-accent hover:underline">Já guardei os códigos</a>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={s} />
      <Field label="Código de 6 dígitos que aparece no app" name="code" autoComplete="one-time-code" inputMode="numeric" maxLength={7} error={err(s, "code")} />
      <Field label="Sua senha" name="password" type="password" autoComplete="current-password" error={err(s, "password")} hint="Confirma que é você mesmo quem está ativando." />
      <div className="max-w-xs"><SubmitButton pendingLabel="Ativando…">Ativar verificação</SubmitButton></div>
    </form>
  );
}

export function DisableTotpForm({ isAdmin }: { isAdmin: boolean }) {
  const [s, action] = useActionState(disableTotpAction, empty);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={s} />
      {isAdmin && (
        <p className="text-sm font-semibold text-sale">Atenção: sem a verificação em duas etapas o painel administrativo fica bloqueado até você ativá-la de novo.</p>
      )}
      <Field label="Código do app (ou de recuperação)" name="code" autoComplete="one-time-code" inputMode="numeric" maxLength={20} error={err(s, "code")} />
      <Field label="Sua senha" name="password" type="password" autoComplete="current-password" error={err(s, "password")} />
      <div className="max-w-xs"><SubmitButton pendingLabel="Desativando…">Desativar verificação</SubmitButton></div>
    </form>
  );
}
