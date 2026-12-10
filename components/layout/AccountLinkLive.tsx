import { AccountLink } from "@/components/layout/AccountLink";
import { getAuthState } from "@/lib/auth/dal";

/**
 * Lê a sessão (cookie => dinâmico), por isso é renderizado dentro de <Suspense> no Header:
 * só este item é dinâmico; o resto do cabeçalho e das páginas continua pré-renderizado.
 * Nunca lança: banco fora => mantém o link genérico.
 */
export async function AccountLinkLive() {
  const state = await getAuthState();
  if (state.status === "authenticated") {
    const first = state.user.name.split(" ")[0];
    return <AccountLink href="/account" label={`Olá, ${first}|Minha conta`} ariaLabel={`Minha conta (${state.user.name})`} />;
  }
  if (state.status === "anonymous") return <AccountLink href="/login" label="Entrar|ou criar conta" ariaLabel="Entrar ou criar conta" />;
  return <AccountLink />;
}
