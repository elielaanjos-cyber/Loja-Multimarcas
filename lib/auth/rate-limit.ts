import "server-only";
import { getDb } from "@/lib/db";

export interface Limit {
  key: string;
  limit: number;
  windowMs: number;
}

/** true se QUALQUER chave já atingiu o limite dentro da janela. */
export async function isLimited(limits: Limit[]): Promise<boolean> {
  const db = getDb();
  const now = Date.now();
  for (const { key, limit, windowMs } of limits) {
    const count = await db.authRateLimit.count({ where: { key, createdAt: { gt: new Date(now - windowMs) } } });
    if (count >= limit) return true;
  }
  return false;
}

export async function recordAttempt(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await getDb().authRateLimit.createMany({ data: keys.map((key) => ({ key })) });
}

export async function clearAttempts(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await getDb().authRateLimit.deleteMany({ where: { key: { in: keys } } });
}
