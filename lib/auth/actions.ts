"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSiteSettings } from "@/lib/site/content";
import { absoluteUrl } from "@/lib/site/url";
import type { FormState } from "@/lib/auth/action-state";
import { notifyNewAdmin, recordAdminAction } from "@/lib/admin/audit";
import { CAPTCHA_FIELD, verifyCaptcha } from "@/lib/auth/captcha";
import { clientIpFrom } from "@/lib/auth/client-ip";
import { RESET_TOKEN_TTL_MS, VERIFY_TOKEN_TTL_MS } from "@/lib/auth/constants";
import { getAuthState } from "@/lib/auth/dal";
import { newDeviceCookie, verifyDeviceCookie } from "@/lib/auth/device";
import { PasswordBusyError } from "@/lib/auth/password";
import { safeNext } from "@/lib/auth/redirect";
import {
  changePasswordSchema, confirmTotpSchema, fieldErrorsOf, forgotSchema, loginSchema, mfaCodeSchema, profileSchema, registerSchema, resetSchema,
} from "@/lib/auth/schemas";
import * as auth from "@/lib/auth/service";
import {
  clearMfaCookie, clearSessionCookie, readDeviceCookie, readMfaToken, readSessionToken, setDeviceCookie, setMfaCookie, setSessionCookie,
} from "@/lib/auth/session-cookie";
import { sendMail, type Mail } from "@/lib/mail/mailer";
import { alreadyRegisteredEmail, resetPasswordEmail, verifyEmailEmail } from "@/lib/mail/templates";

const MSG = {
  unavailable: "Não foi possível concluir agora. Tente novamente em instantes.",
  rateLimited: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
  badLogin: "E-mail ou senha incorretos.",
  badToken: "Este link é inválido ou expirou. Peça um novo link de recuperação.",
  captcha: "Não conseguimos confirmar que você não é um robô. Recarregue a página e tente de novo.",
  mfaExpired: "O tempo para digitar o código acabou. Entre com sua senha novamente.",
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

/** Falha inesperada => mensagem genérica; servidor sobrecarregado de cálculos de senha => "muitas tentativas". */
const crashed = (action: string, error: unknown, values?: Record<string, string>): FormState => {
  if (error instanceof PasswordBusyError) return { message: MSG.rateLimited, values };
  logFailure(action, error);
  return { message: MSG.unavailable, values };
};

async function clientContext() {
  const h = await headers();
  return { ip: clientIpFrom((name) => h.get(name)), userAgent: h.get("user-agent") };
}

/** Envia o e-mail DEPOIS da resposta: o tempo de envio não revela se a conta existe. Falhas só vão para o log. */
function mailLater(label: string, build: (siteName: string) => Mail) {
  after(async () => {
    try {
      await sendMail(build((await getSiteSettings()).name));
    } catch (error) {
      logFailure(`envio do e-mail de ${label}`, error);
    }
  });
}

function failure(result: { error: auth.AuthErrorCode; fieldErrors?: Record<string, string[]> }, values?: Record<string, string>): FormState {
  if (result.error === "rate_limited") return { message: MSG.rateLimited, values };
  if (result.fieldErrors) return { fieldErrors: result.fieldErrors, values };
  return { message: MSG.unavailable, values };
}

/** Login concluído (com ou sem segunda etapa): cookie de sessão, cookie de dispositivo conhecido e aviso de novo admin. */
async function completeLogin(result: { user: auth.AuthUser; token: string; expiresAt: Date; promoted: boolean }, ip: string) {
  await setSessionCookie(result.token, result.expiresAt);
  await setDeviceCookie(newDeviceCookie(result.user.email));
  if (result.promoted) after(() => notifyNewAdmin(result.user, ip));
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = { name: str(formData, "name"), email: str(formData, "email"), password: str(formData, "password"), confirmPassword: str(formData, "confirmPassword") };
  const values = { name: raw.name, email: raw.email };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const ctx = await clientContext();
  if (!(await verifyCaptcha(str(formData, CAPTCHA_FIELD), ctx.ip))) return { message: MSG.captcha, values };
  let result;
  try {
    result = await auth.registerUser({ name: parsed.data.name, email: parsed.data.email, password: parsed.data.password, ...ctx });
  } catch (error) {
    return crashed("cadastro", error, values);
  }
  if (result.ok) {
    const { user, verifyToken } = result;
    mailLater("confirmação", (siteName) => ({
      to: user.email,
      ...verifyEmailEmail({ name: user.name, link: absoluteUrl(`/verificar-email?token=${encodeURIComponent(verifyToken)}`), siteName, ttlHours: VERIFY_TOKEN_TTL_MS / 3_600_000 }),
    }));
  } else if (result.error === "email_taken" && "existing" in result) {
    const { existing } = result;
    mailLater("conta já existente", (siteName) => ({
      to: existing.to,
      ...alreadyRegisteredEmail({ name: existing.name, loginLink: absoluteUrl("/login"), resetLink: absoluteUrl("/esqueci-senha"), siteName }),
    }));
  } else {
    return failure(result, values);
  }
  // Mesma resposta exista o e-mail ou não: o cadastro não revela quem já é cliente.
  return {
    ok: true,
    message: `Pronto! Enviamos um e-mail para ${parsed.data.email}. Clique no link dele para confirmar o endereço e depois entre com seu e-mail e senha. Confira também o spam.`,
  };
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = loginSchema.safeParse({ email: values.email, password: str(formData, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const ctx = await clientContext();
  if (!(await verifyCaptcha(str(formData, CAPTCHA_FIELD), ctx.ip))) return { message: MSG.captcha, values };
  const next = safeNext(str(formData, "next"));
  let result;
  try {
    const device = verifyDeviceCookie(await readDeviceCookie(), parsed.data.email);
    result = await auth.loginUser({ ...parsed.data, ...ctx, device });
    if (result.ok && result.mfaRequired) await setMfaCookie(result.challengeToken, result.expiresAt);
    else if (result.ok) await completeLogin(result, ctx.ip);
  } catch (error) {
    return crashed("login", error, values);
  }
  if (!result.ok) return result.error === "invalid_credentials" ? { message: MSG.badLogin, values } : failure(result, values);
  if (result.mfaRequired) redirect(`/login/verificacao?next=${encodeURIComponent(next)}`);
  redirect(next);
}

/** Segunda etapa do login: código do app autenticador ou código de recuperação. */
export async function mfaLoginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = mfaCodeSchema.safeParse({ code: str(formData, "code") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const ctx = await clientContext();
  let result;
  try {
    result = await auth.completeMfaLogin({ challengeToken: await readMfaToken(), code: parsed.data.code, userAgent: ctx.userAgent });
    if (result.ok) {
      await clearMfaCookie();
      await completeLogin(result, ctx.ip);
    } else if (result.error === "invalid_token") {
      await clearMfaCookie();
    }
  } catch (error) {
    return crashed("login (segunda etapa)", error);
  }
  if (!result.ok) {
    if (result.error === "invalid_token") return { message: MSG.mfaExpired };
    if (result.error === "rate_limited") return { message: MSG.rateLimited };
    return { fieldErrors: { code: ["Código incorreto. Use o código que aparece agora no app."] } };
  }
  redirect(result.usedRecoveryCode ? "/account/seguranca?recuperacao=1" : safeNext(str(formData, "next")));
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
  if (!(await verifyCaptcha(str(formData, CAPTCHA_FIELD), ctx.ip))) return { message: MSG.captcha, values };
  // Mesma resposta exista a conta ou não (e mesmo com limite/falha de e-mail): não revela quais e-mails estão cadastrados.
  const generic: FormState = { ok: true, message: "Se existir uma conta com este e-mail, enviamos as instruções para redefinir a senha. Confira também o spam." };
  try {
    const { mail } = await auth.requestPasswordReset({ email: parsed.data.email, ip: ctx.ip });
    if (mail) {
      mailLater("recuperação", (siteName) => ({
        to: mail.to,
        ...resetPasswordEmail({ name: mail.name, link: absoluteUrl(`/redefinir-senha?token=${encodeURIComponent(mail.token)}`), siteName, ttlMinutes: RESET_TOKEN_TTL_MS / 60_000 }),
      }));
    }
  } catch (error) {
    return crashed("recuperação de senha", error, values);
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
    return crashed("redefinição de senha", error);
  }
  if (!result.ok) return result.error === "invalid_token" ? { message: MSG.badToken } : failure(result);
  await clearSessionCookie();
  redirect("/login?reset=1");
}

/** Botão "Confirmar meu e-mail" da página aberta pelo link (POST: robôs que só abrem links não confirmam nada). */
export async function verifyEmailAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = str(formData, "token");
  if (token.length < 10 || token.length > 200) return { message: "Este link de confirmação é inválido ou expirou." };
  const ctx = await clientContext();
  let result;
  try {
    result = await auth.verifyEmail({ token, ip: ctx.ip });
  } catch (error) {
    return crashed("confirmação de e-mail", error);
  }
  if (!result.ok) {
    return result.error === "rate_limited"
      ? { message: MSG.rateLimited }
      : { message: "Este link de confirmação é inválido ou expirou. Entre na sua conta para pedir um novo." };
  }
  if (result.promoted) {
    const user = result.user;
    after(() => notifyNewAdmin(user, ctx.ip));
  }
  const state = await getAuthState();
  redirect(state.status === "authenticated" ? "/account/seguranca?verificado=1" : "/login?verificado=1");
}

/** Reenvia o link de confirmação para quem está logado. */
export async function resendVerificationAction(): Promise<FormState> {
  const state = await getAuthState();
  if (state.status === "anonymous") redirect("/login?next=%2Faccount%2Fseguranca");
  if (state.status === "unavailable") return { message: MSG.unavailable };
  let result;
  try {
    result = await auth.requestEmailVerification(state.user.id);
  } catch (error) {
    return crashed("reenvio da confirmação", error);
  }
  if (!result.ok) return failure(result);
  const mail = result.mail;
  if (!mail) return { ok: true, message: "Seu e-mail já está confirmado." };
  mailLater("confirmação", (siteName) => ({
    to: mail.to,
    ...verifyEmailEmail({ name: mail.name, link: absoluteUrl(`/verificar-email?token=${encodeURIComponent(mail.token)}`), siteName, ttlHours: VERIFY_TOKEN_TTL_MS / 3_600_000 }),
  }));
  return { ok: true, message: `Enviamos um novo link para ${mail.to}. Confira também o spam.` };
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
    return crashed("troca de senha", error);
  }
  if (!result.ok) return failure(result);
  if (state.user.role === "ADMIN") await recordAdminAction("Alterou a própria senha");
  return { ok: true, message: "Senha alterada. Os outros dispositivos foram desconectados." };
}

// ---------- verificação em duas etapas ----------

/** Gera o segredo (pendente) e mostra o QR code. */
export async function startTotpSetupAction(): Promise<void> {
  const state = await getAuthState();
  if (state.status !== "authenticated") redirect("/login?next=%2Faccount%2Fseguranca");
  if (!state.user.mfaEnabled) {
    try {
      await auth.startTotpSetup(state.user.id);
    } catch (error) {
      logFailure("início da verificação em duas etapas", error);
    }
  }
  redirect("/account/seguranca?configurar=1");
}

export async function confirmTotpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const state = await getAuthState();
  if (state.status === "anonymous") redirect("/login?next=%2Faccount%2Fseguranca");
  if (state.status === "unavailable") return { message: MSG.unavailable };
  const parsed = confirmTotpSchema.safeParse({ password: str(formData, "password"), code: str(formData, "code") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  let result;
  try {
    result = await auth.confirmTotpSetup({ userId: state.user.id, ...parsed.data, currentToken: await readSessionToken() });
  } catch (error) {
    return crashed("ativação da verificação em duas etapas", error);
  }
  if (!result.ok) {
    if (result.error === "invalid_token") return { message: "A configuração expirou. Clique em “Ativar” de novo para gerar outro QR code." };
    return failure(result);
  }
  if (state.user.role === "ADMIN") await recordAdminAction("Ativou a verificação em duas etapas");
  // Sem revalidatePath de propósito: re-renderizar a página agora trocaria o formulário pelo estado "ativada" e os códigos
  // de recuperação sumiriam antes de serem lidos. O link "Já guardei os códigos" recarrega a página.
  return { ok: true, message: "Verificação em duas etapas ativada. Os outros dispositivos foram desconectados.", recoveryCodes: result.recoveryCodes };
}

export async function disableTotpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const state = await getAuthState();
  if (state.status === "anonymous") redirect("/login?next=%2Faccount%2Fseguranca");
  if (state.status === "unavailable") return { message: MSG.unavailable };
  const parsed = confirmTotpSchema.safeParse({ password: str(formData, "password"), code: str(formData, "code") });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  let result;
  try {
    result = await auth.disableTotp({ userId: state.user.id, ...parsed.data, currentToken: await readSessionToken() });
  } catch (error) {
    return crashed("desativação da verificação em duas etapas", error);
  }
  if (!result.ok) return failure(result);
  if (state.user.role === "ADMIN") await recordAdminAction("Desativou a verificação em duas etapas");
  redirect("/account/seguranca?desativado=1");
}
