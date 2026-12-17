import "server-only";
import { cache } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { readSessionToken } from "@/lib/auth/session-cookie";
import { roleAllows, type Role } from "@/lib/auth/roles";
import { adminSetupPending } from "@/lib/auth/admin-policy";
import { validateSession, type AuthUser } from "@/lib/auth/service";

/**
 * Camada de acesso à autenticação (DAL). TODA verificação de acesso passa por aqui, e a sessão é conferida
 * no banco a cada requisição: o proxy só faz uma checagem otimista (existe cookie?).
 *
 * Cache Components: ler cookies só é permitido dentro de <Suspense> (o layout de /account e de (auth) já o fazem).
 * Nada aqui é cacheado: revogar uma sessão precisa valer imediatamente.
 */
export type AuthState = { status: "authenticated"; user: AuthUser } | { status: "anonymous" } | { status: "unavailable" };

/** Nunca lança: banco fora vira `unavailable` (lançar erro no render dinâmico pode deixar a resposta aberta). */
export const getAuthState = cache(async (): Promise<AuthState> => {
  try {
    const user = await validateSession(await readSessionToken());
    return user ? { status: "authenticated", user } : { status: "anonymous" };
  } catch (error) {
    // cookies()/headers() sob PPR lançam um sinal interno do Next que NÃO pode ser engolido (ver docs: unstable_rethrow).
    unstable_rethrow(error);
    console.error(`[auth] falha ao validar sessão: ${(error as Error).name}`);
    return { status: "unavailable" };
  }
});

/** Usuário logado ou redireciona para /login?next=... ; `"unavailable"` quando o banco está fora (a página mostra o aviso). */
export async function loadUser(returnTo = "/account", requiredRole: Role = "CUSTOMER"): Promise<AuthUser | "unavailable"> {
  const state = await getAuthState();
  if (state.status === "unavailable") return "unavailable";
  if (state.status === "anonymous") redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  // Sem permissão: não revela que a área existe.
  if (!roleAllows(state.user.role, requiredRole)) redirect("/");
  // Administrador sem e-mail confirmado ou sem verificação em duas etapas: primeiro termina a configuração.
  if (requiredRole === "ADMIN" && adminSetupPending(state.user)) redirect("/account/seguranca?admin=1");
  return state.user;
}
