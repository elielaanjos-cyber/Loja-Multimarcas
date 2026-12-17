import "server-only";
import { headers } from "next/headers";
import { getAuthState } from "@/lib/auth/dal";
import { clientIpFrom } from "@/lib/auth/client-ip";
import { getDb } from "@/lib/db";
import { sendMail } from "@/lib/mail/mailer";
import { newAdminEmail } from "@/lib/mail/templates";
import { getSiteSettings } from "@/lib/site/content";

/**
 * Registro do que cada administrador fez no painel (quem, o quê, em qual item, quando, de qual IP).
 * Nunca derruba a ação: se gravar o registro falhar, a alteração já feita continua valendo e o erro vai para o log.
 */
export async function recordAdminAction(action: string, target?: string | null): Promise<void> {
  try {
    const state = await getAuthState();
    const user = state.status === "authenticated" ? state.user : null;
    const h = await headers();
    await getDb().adminAuditLog.create({
      data: {
        userId: user?.id ?? null,
        userEmail: user?.email ?? "(desconhecido)",
        action: action.slice(0, 120),
        target: target ? target.slice(0, 200) : null,
        ip: clientIpFrom((n) => h.get(n)),
      },
    });
  } catch (error) {
    console.error(`[audit] falha ao registrar "${action}": ${(error as Error).name}`);
  }
}

export interface AuditEntry {
  id: string;
  userEmail: string;
  action: string;
  target: string | null;
  createdAt: Date;
}

export async function listRecentAdminActions(limit = 15): Promise<AuditEntry[]> {
  return getDb().adminAuditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, userEmail: true, action: true, target: true, createdAt: true },
  });
}

/**
 * Uma conta acabou de virar ADMIN (ADMIN_EMAILS + e-mail confirmado): registra e avisa por e-mail TODOS os
 * administradores (inclusive o novo, para que ele também saiba). Roda depois da resposta; falhas só vão para o log.
 */
export async function notifyNewAdmin(user: { id: string; name: string; email: string }, ip: string): Promise<void> {
  const db = getDb();
  try {
    await db.adminAuditLog.create({ data: { userId: user.id, userEmail: user.email, action: "Conta passou a ser administradora", target: user.email, ip } });
    const admins = await db.user.findMany({ where: { role: "ADMIN", isActive: true }, select: { email: true } });
    const siteName = (await getSiteSettings()).name;
    const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date());
    const mail = newAdminEmail({ adminName: user.name, adminEmail: user.email, siteName, when });
    await Promise.allSettled(admins.map((a) => sendMail({ to: a.email, ...mail })));
  } catch (error) {
    console.error(`[audit] falha ao avisar sobre novo administrador: ${(error as Error).name}`);
  }
}
