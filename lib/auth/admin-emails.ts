/**
 * Administradores definidos por variável de ambiente: `ADMIN_EMAILS="dono@loja.com, outra@loja.com"`.
 * Uma conta com um desses e-mails vira ADMIN ao se cadastrar ou ao entrar. Tirar o e-mail da lista NÃO rebaixa
 * a conta (use `npm run user:role -- email CUSTOMER`). O e-mail do cadastro não é verificado: crie a sua conta
 * logo depois de configurar a variável, antes de divulgar o site.
 */
export function isEnvAdminEmail(email: string, env: string | undefined = process.env.ADMIN_EMAILS): boolean {
  if (!env) return false;
  const target = email.trim().toLowerCase();
  return env.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean).includes(target);
}
