"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { siteConfig } from "@/data/site";
import { getSiteSettings } from "@/lib/site/content";
import type { FormState } from "@/lib/auth/action-state";
import { RESET_TOKEN_TTL_MS } from "@/lib/auth/constants";
import { getAuthState } from "@/lib/auth/dal";
import { safeNext } from "@/lib/auth/redirect";
import {
  changePasswordSchema, fieldErrorsOf, forgotSchema, loginSchema, profileSchema, registerSchema, resetSchema,
} from "@/lib/auth/schemas";
import * as auth from "@/lib/auth/service";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "@/lib/auth/session-cookie";
import { sendMail } from "@/lib/mail/mailer";
import { resetPasswordEmail } from "@/lib/mail/templates";

const MSG = {
  unavailable: "Não foi possível concluir agora. Tente novamente em instantes.",
  rateLimited: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
  badLogin: "E-mail ou senha incorretos.",
  badToken: "Este link é inválido ou expirou. Peça um novo link de recuperação.",
};

const str = (fd: FormData, key: string) => (typeof fd.get(key) === "string" ? (fd.get(key) as string) : "");

/** Registra só o tipo do erro: a mensagem do driver pode conter host/usuário do banco. */
const logFailure = (action: string, error: unknown) => {
  const e = error instanceof Error ? error : new Error("Unknown error");
  const cause = e.cause instanceof Error ? e.cause : null;
  const code = "code" in e ? String(e.code) : null;
  console.error(`[auth] falha em ${action}`, {
    name: e.name,
    code,
    causeName: cause?.name ?? null,
    causeCode: cause && "code" in cause ? String(cause.code) : null,
  });
};

async function clientContext() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return { ip, userAgent: h.get("user-agent") };
}

function failure(result: { error: auth.AuthErrorCode; fieldErrors?: Record<string, string[]> }, values?: Record<string, string>): FormState {
  if (result.error === "rate_limited") return { message: MSG.rateLimited, values };
  if (result.fieldErrors) return { fieldErrors: result.fieldErrors, values };
  return { message: MSG.unavailable, values };
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = { name: str(formData, "name"), email: str(formData, "email"), password: str(formData, "password"), confirmPassword: str(formData, "confirmPassword") };
  const values = { name: raw.name, email: raw.email };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const ctx = await clientContext();
  let result;
  try {
    result = await auth.registerUser({ name: parsed.data.name, email: parsed.data.email, password: parsed.data.password, ...ctx });
    if (result.ok) await setSessionCookie(result.token, result.expiresAt);
  } catch (error) {
    logFailure("cadastro", error);
    return { message: MSG.unavailable, values };
  }
  if (!result.ok) return failure(result, values);
  redirect(safeNext(str(formData, "next")));
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = loginSchema.safeParse({ email: values.email, password: str(formData, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const ctx = await clientContext();
  let result;
  try {
    result = await auth.loginUser({ ...parsed.data, ...ctx });
    if (result.ok) await setSessionCookie(result.token, result.expiresAt);
  } catch (error) {
    logFailure("login", error);
    return { message: MSG.unavailable, values };
  }
  if (!result.ok) return result.error === "invalid_credentials" ? { message: MSG.badLogin, values } : failure(result, values);
  redirect(safeNext(str(formData, "next")));
}

export async function logoutAction(): Promise<void> {
  try {
    await auth.revokeSession(await readSessionToken());
  } catch (error) {
    logFailure("logout", error);
  }
  await clearSessionCookie();
  redirect("/");
}

export async function logoutAllAction(): Promise<void> {
  const state = await getAuthState();
  if (state.status === "authenticated") {
    try {
      await auth.revokeAllSessions(state.user.id);
    } catch (error) {
      logFailure("logout-all", error);
    }
  }
  await clearSessionCookie();
  redirect("/login");
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = forgotSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const ctx = await clientContext();
  // Mesma resposta exista a conta ou não (e mesmo com limite/falha de e-mail): não revela quais e-mails estão cadastrados.
  const generic: FormState = { ok: true, message: "Se existir uma conta com este e-mail, enviamos as instruções para redefinir a senha. Confira também o spam." };
  try {
    const { mail } = await auth.requestPasswordReset({ email: parsed.data.email, ip: ctx.ip });
    if (mail) {
      const link = `${siteConfig.url}/redefinir-senha?token=${encodeURIComponent(mail.token)}`;
      // Depois da resposta: o tempo de envio não distingue e-mail existente de inexistente.
      after(async () => {
        try {
          await sendMail({ to: mail.to, ...resetPasswordEmail({ name: mail.name, link, siteName: (await getSiteSettings()).name, ttlMinutes: RESET_TOKEN_TTL_MS / 60_000 }) });
        } catch (error) {
          logFailure("envio do e-mail de recuperação", error);
        }
      });
    }
  } catch (error) {
    logFailure("recuperação de senha", error);
    return { message: MSG.unavailable, values };
  }
  return generic;
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetSchema.safeParse({ token: str(formData, "token"), password: str(formData, "password"), confirmPassword: str(formData, "confirmPassword") });
  if (!parsed.success) {
    const f = fieldErrorsOf(parsed.error);
    return f.token ? { message: MSG.badToken } : { fieldErrors: f };
  }
  const ctx = await clientContext();
  let result;
  try {
    result = await auth.resetPassword({ token: parsed.data.token, password: parsed.data.password, ip: ctx.ip });
  } catch (error) {
    logFailure("redefinição de senha", error);
    return { message: MSG.unavailable };
  }
  if (!result.ok) return result.error === "invalid_token" ? { message: MSG.badToken } : failure(result);
  await clearSessionCookie();
  redirect("/login?reset=1");
}

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const state = await getAuthState();
  if (state.status === "anonymous") redirect("/login?next=%2Faccount%2Fdados");
  if (state.status === "unavailable") return { message: MSG.unavailable };
  const values = { name: str(formData, "name"), phone: str(formData, "phone") };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    await auth.updateProfile(state.user.id, parsed.data);
  } catch (error) {
    logFailure("atualização de perfil", error);
    return { message: MSG.unavailable, values };
  }
  revalidatePath("/", "layout"); // atualiza o nome no cabeçalho
  return { ok: true, message: "Dados atualizados.", values: { name: parsed.data.name, phone: parsed.data.phone ?? "" } };
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const state = await getAuthState();
  if (state.status === "anonymous") redirect("/login?next=%2Faccount%2Fsenha");
  if (state.status === "unavailable") return { message: MSG.unavailable };
  const parsed = changePasswordSchema.safeParse({ currentPassword: str(formData, "currentPassword"), newPassword: str(formData, "newPassword"), confirmPassword: str(formData, "confirmPassword") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  let result;
  try {
    result = await auth.changePassword({ userId: state.user.id, currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword, currentToken: await readSessionToken() });
  } catch (error) {
    logFailure("troca de senha", error);
    return { message: MSG.unavailable };
  }
  if (!result.ok) return failure(result);
  return { ok: true, message: "Senha alterada. Os outros dispositivos foram desconectados." };
}
