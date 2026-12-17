"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Captcha } from "@/components/auth/Captcha";
import { Field } from "@/components/auth/Field";
import { FormMessage, SubmitButton, err } from "@/components/auth/FormParts";
import {
  changePasswordAction, forgotPasswordAction, loginAction, mfaLoginAction, registerAction, resendVerificationAction, resetPasswordAction,
  updateProfileAction, verifyEmailAction,
} from "@/lib/auth/actions";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/constants";
import type { FormState } from "@/lib/auth/action-state";

const empty: FormState = {};
const form = "space-y-4";
const alt = "text-sm font-semibold text-accent hover:underline";

export function LoginForm({ next }: { next: string }) {
  const [s, action] = useActionState(loginAction, empty);
  return (
    <form action={action} className={form} noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={s} />
      <Field label="E-mail" name="email" type="email" autoComplete="username" inputMode="email" defaultValue={s.values?.email} error={err(s, "email")} />
      <Field label="Senha" name="password" type="password" autoComplete="current-password" error={err(s, "password")} />
      <Captcha resetKey={s} />
      <SubmitButton pendingLabel="Entrando…">Entrar</SubmitButton>
      <p className="flex justify-between">
        <Link href="/esqueci-senha" className={alt}>Esqueci minha senha</Link>
        <Link href={`/cadastro${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`} className={alt}>Criar conta</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const [s, action] = useActionState(registerAction, empty);
  if (s.ok) {
    return (
      <div className={form}>
        <FormMessage state={s} />
        <p className="text-center text-sm"><Link href="/login" className={alt}>Ir para o login</Link></p>
      </div>
    );
  }
  return (
    <form action={action} className={form} noValidate>
      <FormMessage state={s} />
      <Field label="Nome completo" name="name" autoComplete="name" defaultValue={s.values?.name} error={err(s, "name")} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={s.values?.email} error={err(s, "email")} />
      <Field label="Senha" name="password" type="password" autoComplete="new-password" error={err(s, "password")} hint={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres. Uma frase longa funciona bem.`} />
      <Field label="Confirmar senha" name="confirmPassword" type="password" autoComplete="new-password" error={err(s, "confirmPassword")} />
      <Captcha resetKey={s} />
      <SubmitButton pendingLabel="Criando conta…">Criar conta</SubmitButton>
      <p className="text-center text-sm">Já tem conta? <Link href="/login" className={alt}>Entrar</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [s, action] = useActionState(forgotPasswordAction, empty);
  return (
    <form action={action} className={form} noValidate>
      <FormMessage state={s} />
      <Field label="E-mail da conta" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={s.values?.email} error={err(s, "email")} />
      <Captcha resetKey={s} />
      <SubmitButton pendingLabel="Enviando…">Enviar link de recuperação</SubmitButton>
      <p className="text-center text-sm"><Link href="/login" className={alt}>Voltar para o login</Link></p>
    </form>
  );
}

/** Segunda etapa do login: código do app autenticador (ou código de recuperação). */
export function MfaLoginForm({ next }: { next: string }) {
  const [s, action] = useActionState(mfaLoginAction, empty);
  return (
    <form action={action} className={form} noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={s} />
      <Field
        label="Código de verificação" name="code" autoComplete="one-time-code" inputMode="numeric" maxLength={20} error={err(s, "code")}
        hint="Os 6 números que aparecem agora no app autenticador. Sem o celular? Use um código de recuperação."
      />
      <SubmitButton pendingLabel="Conferindo…">Confirmar</SubmitButton>
      <p className="text-center text-sm"><Link href="/login" className={alt}>Voltar para o login</Link></p>
    </form>
  );
}

/** Página aberta pelo link do e-mail: o botão confirma (POST), para que robôs que só abrem links não confirmem nada. */
export function VerifyEmailForm({ token }: { token: string }) {
  const [s, action] = useActionState(verifyEmailAction, empty);
  return (
    <form action={action} className={form} noValidate>
      <input type="hidden" name="token" value={token} />
      <FormMessage state={s} />
      <SubmitButton pendingLabel="Confirmando…">Confirmar meu e-mail</SubmitButton>
    </form>
  );
}

export function ResendVerificationForm() {
  const [s, action] = useActionState(resendVerificationAction, empty);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={s} />
      <div className="max-w-xs"><SubmitButton pendingLabel="Enviando…">Reenviar e-mail de confirmação</SubmitButton></div>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [s, action] = useActionState(resetPasswordAction, empty);
  return (
    <form action={action} className={form} noValidate>
      <input type="hidden" name="token" value={token} />
      <FormMessage state={s} />
      <Field label="Nova senha" name="password" type="password" autoComplete="new-password" error={err(s, "password")} hint={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres.`} />
      <Field label="Confirmar nova senha" name="confirmPassword" type="password" autoComplete="new-password" error={err(s, "confirmPassword")} />
      <SubmitButton pendingLabel="Salvando…">Redefinir senha</SubmitButton>
      <p className="text-center text-sm"><Link href="/esqueci-senha" className={alt}>Pedir um novo link</Link></p>
    </form>
  );
}

export function ProfileForm({ name, email, phone }: { name: string; email: string; phone: string }) {
  const [s, action] = useActionState(updateProfileAction, empty);
  return (
    <form action={action} className={form} noValidate>
      <FormMessage state={s} />
      <Field label="Nome completo" name="name" autoComplete="name" defaultValue={s.values?.name ?? name} error={err(s, "name")} />
      <Field label="Telefone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required={false} defaultValue={s.values?.phone ?? phone} error={err(s, "phone")} hint="Com DDD. Somente números são guardados." />
      <div>
        <p className="mb-1 text-sm font-semibold">E-mail</p>
        <p className="rounded-md bg-surface-muted px-3 py-2.5 text-sm">{email}</p>
        <p className="mt-1 text-xs text-ink-muted">A troca de e-mail ainda não está disponível.</p>
      </div>
      <div className="max-w-xs"><SubmitButton pendingLabel="Salvando…">Salvar alterações</SubmitButton></div>
    </form>
  );
}

export function PasswordForm() {
  const [s, action] = useActionState(changePasswordAction, empty);
  return (
    <form action={action} className={form} noValidate>
      <FormMessage state={s} />
      <Field label="Senha atual" name="currentPassword" type="password" autoComplete="current-password" error={err(s, "currentPassword")} />
      <Field label="Nova senha" name="newPassword" type="password" autoComplete="new-password" error={err(s, "newPassword")} hint={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres. Os outros dispositivos serão desconectados.`} />
      <Field label="Confirmar nova senha" name="confirmPassword" type="password" autoComplete="new-password" error={err(s, "confirmPassword")} />
      <div className="max-w-xs"><SubmitButton pendingLabel="Salvando…">Alterar senha</SubmitButton></div>
    </form>
  );
}
