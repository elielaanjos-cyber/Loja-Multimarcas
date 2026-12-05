import "server-only";
import { getAuthState } from "@/lib/auth/dal";
import { adminFromState, type AdminAuth } from "@/lib/auth/admin-policy";

export { ADMIN_DENIAL_MESSAGES, type AdminAuth, type AdminDenial } from "@/lib/auth/admin-policy";

/**
 * Autorização administrativa para Server Actions, Route Handlers e qualquer operação que MUDE dados.
 *
 *  - Valida a sessão no banco a cada chamada (mesma fonte que `loadUser`: `getAuthState`, em lib/auth/dal.ts).
 *  - Confirma `role === "ADMIN"` no servidor.
 *  - NUNCA redireciona e NUNCA lança: devolve `{ ok: false, reason }` e quem chama decide a resposta
 *    (a Server Action devolve uma mensagem; o Route Handler, 401/403).
 *  - Banco fora => `unavailable` (nunca concede acesso).
 *
 * Páginas continuam usando `loadUser(returnTo, "ADMIN")` (redireciona para /login ou /).
 * Uma Server Action pode ser chamada por POST direto, sem passar pela página: por isso TODA action
 * administrativa chama `requireAdmin()` como primeira instrução (e o proxy não é uma garantia).
 */
export async function requireAdmin(): Promise<AdminAuth> {
  return adminFromState(await getAuthState());
}
