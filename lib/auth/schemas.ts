import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/constants";

export const normalizeEmail = (value: string) => value.normalize("NFKC").trim().toLowerCase();

const email = z
  .string()
  .max(254, "E-mail muito longo.")
  .transform(normalizeEmail)
  .pipe(z.email({ error: "Informe um e-mail válido." }));

const name = z
  .string()
  .transform((v) => v.normalize("NFKC").trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(2, "Informe seu nome.")
      .max(100, "Nome muito longo.")
      .refine((v) => /\p{L}/u.test(v), "Informe um nome válido."),
  );

/** Telefone opcional (BR). Guarda só os dígitos: 10 ou 11 (com DDD). */
const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .refine((v) => v === "" || v.length === 10 || v.length === 11, "Informe o telefone com DDD (10 ou 11 dígitos).")
  .transform((v) => (v === "" ? null : v));

/** Só o comprimento aqui; a política (senhas comuns, e-mail na senha) roda no serviço, com os dados da conta. */
const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .max(PASSWORD_MAX_LENGTH, `A senha deve ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`);

const anyPassword = z.string().min(1, "Informe a senha.").max(PASSWORD_MAX_LENGTH, "Senha inválida.");

const confirm = (data: { password?: string; newPassword?: string; confirmPassword: string }, key: "password" | "newPassword") =>
  data.confirmPassword === data[key];
const mismatch = { message: "As senhas não conferem.", path: ["confirmPassword"] };

export const registerSchema = z
  .object({ name, email, password: newPassword, confirmPassword: z.string() })
  .refine((d) => confirm(d, "password"), mismatch);

export const loginSchema = z.object({ email, password: anyPassword });
export const forgotSchema = z.object({ email });
export const resetSchema = z
  .object({ token: z.string().min(10).max(200), password: newPassword, confirmPassword: z.string() })
  .refine((d) => confirm(d, "password"), mismatch);
export const profileSchema = z.object({ name, phone });
export const changePasswordSchema = z
  .object({ currentPassword: anyPassword, newPassword, confirmPassword: z.string() })
  .refine((d) => confirm(d, "newPassword"), mismatch);

/** Código do app autenticador (6 dígitos) ou código de recuperação (xxxx-xxxx-xx). */
const secondFactor = z
  .string()
  .trim()
  .min(6, "Digite o código de 6 dígitos do app.")
  .max(20, "Código inválido.");

export const mfaCodeSchema = z.object({ code: secondFactor });
export const confirmTotpSchema = z.object({ password: anyPassword, code: secondFactor });

export type FieldErrors = Record<string, string[]>;
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}
