import "server-only";
import { roleAllows } from "@/lib/auth/roles";
import { validateSession, type AuthUser } from "@/lib/auth/service";

/**
 * Política de acesso administrativo, SEM APIs do Next (testável direto no banco, como lib/auth/service.ts).
 * A fonte da verdade é sempre o banco: o papel vem de `User.role` lido na validação da sessão, nunca de
 * cookie, parâmetro, cabeçalho ou campo de formulário enviado pelo navegador.
 */
export type AdminDenial = "unauthenticated" | "forbidden" | "setup_required" | "unavailable";
export type AdminAuth = { ok: true; user: AuthUser } | { ok: false; reason: AdminDenial };

/** Estado mínimo de sessão (compatível com `AuthState` de lib/auth/dal.ts). */
export type SessionLike = { status: "authenticated"; user: AuthUser } | { status: "anonymous" } | { status: "unavailable" };

/** Conta ADMIN que ainda não pode usar o painel: falta confirmar o e-mail ou ligar a verificação em duas etapas. */
export const adminSetupPending = (user: AuthUser) => user.role === "ADMIN" && (!user.emailVerified || !user.mfaEnabled);

export function adminFromState(state: SessionLike): AdminAuth {
  if (state.status === "unavailable") return { ok: false, reason: "unavailable" };
  if (state.status === "anonymous") return { ok: false, reason: "unauthenticated" };
  if (!roleAllows(state.user.role, "ADMIN")) return { ok: false, reason: "forbidden" };
  return adminSetupPending(state.user) ? { ok: false, reason: "setup_required" } : { ok: true, user: state.user };
}

/** Valida o token de sessão no banco e aplica a política. Falha de infraestrutura => `unavailable` (nunca concede acesso). */
export async function authorizeSessionToken(token: string | null | undefined): Promise<AdminAuth> {
  try {
    const user = await validateSession(token);
    return adminFromState(user ? { status: "authenticated", user } : { status: "anonymous" });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** Mensagens para o administrador (sem detalhes internos). */
export const ADMIN_DENIAL_MESSAGES: Record<AdminDenial, string> = {
  unauthenticated: "Sua sessão expirou. Entre novamente para continuar.",
  forbidden: "Você não tem permissão para executar esta operação.",
  setup_required: "Confirme seu e-mail e ative a verificação em duas etapas (Minha conta > Segurança) para usar o painel.",
  unavailable: "Não foi possível verificar sua permissão agora. Tente novamente em instantes.",
};
