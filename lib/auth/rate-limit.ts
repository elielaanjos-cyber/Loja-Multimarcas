import "server-only";
import { getDb } from "@/lib/db";

export interface Limit {
  key: string;
  limit: number;
  windowMs: number;
}

export type Reservation = { limited: true } | { limited: false; release: () => Promise<void> };

/**
 * Reserva UMA tentativa em cada chave e só então confere os limites (atômico sem trava).
 * Cada pedido grava a sua linha ANTES de contar: com N pedidos simultâneos, o k-ésimo a gravar enxerga pelo menos k
 * linhas, então no máximo `limit` passam, mesmo disparados todos ao mesmo tempo (o antigo "conta e depois grava"
 * deixava todos passarem).
 *  - Estourou o limite: a reserva é desfeita (tentativas recusadas não prolongam o bloqueio) e volta `limited`.
 *  - Passou: a tentativa fica contando. Quem chama pode `release()` quando ela não deve contar (ex.: login certo).
 */
export async function reserve(limits: Limit[]): Promise<Reservation> {
  if (limits.length === 0) return { limited: false, release: async () => {} };
  const db = getDb();
  const rows = await db.authRateLimit.createManyAndReturn({ data: limits.map(({ key }) => ({ key })), select: { id: true } });
  const ids = rows.map((r) => r.id);
  const release = async () => {
    await db.authRateLimit.deleteMany({ where: { id: { in: ids } } });
  };
  const now = Date.now();
  for (const { key, limit, windowMs } of limits) {
    const count = await db.authRateLimit.count({ where: { key, createdAt: { gt: new Date(now - windowMs) } } });
    if (count > limit) {
      await release();
      return { limited: true };
    }
  }
  return { limited: false, release };
}

/** Zera as tentativas de uma chave (ex.: login certo zera as falhas daquele e-mail). */
export async function clearAttempts(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await getDb().authRateLimit.deleteMany({ where: { key: { in: keys } } });
}
