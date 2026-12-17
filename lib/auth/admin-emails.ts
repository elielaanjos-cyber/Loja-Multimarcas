/**
 * Administradores definidos por variável de ambiente: `ADMIN_EMAILS="dono@loja.com, outra@loja.com"`.
 * Uma conta com um desses e-mails vira ADMIN quando o e-mail está CONFIRMADO (pelo link de confirmação ou por uma
 * redefinição de senha) e ela entra ou confirma. Quem só cadastra o e-mail de outra pessoa nunca vira ADMIN.
 * Tirar o e-mail da lista NÃO rebaixa a conta (use `npm run user:role -- email CUSTOMER`).
 */
export function isEnvAdminEmail(email: string, env: string | undefined = process.env.ADMIN_EMAILS): boolean {
  if (!env) return false;
  const target = email.trim().toLowerCase();
  return env.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean).includes(target);
}
