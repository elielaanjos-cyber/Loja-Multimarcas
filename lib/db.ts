import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { CatalogUnavailableError } from "@/lib/catalog-errors";

/**
 * Cliente Prisma 7 com driver adapter (pg). Criado sob demanda: importar este módulo
 * não abre conexão nem exige DATABASE_URL (build/lint/tsc funcionam sem segredos).
 * A instância fica em globalThis para sobreviver ao hot reload do `next dev`.
 */
const globalForPrisma = globalThis as unknown as { __lojaPrisma?: PrismaClient };

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new CatalogUnavailableError(
      "DATABASE_URL não está definida. Copie .env.example para .env e preencha a conexão do PostgreSQL.",
    );
  }
  const adapter = new PrismaPg({
    connectionString,
    // Poucas conexões por instância: com pooler (Supabase) e serverless, muitas instâncias somam rápido.
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });
  return new PrismaClient({ adapter });
}

export function getDb(): PrismaClient {
  return (globalForPrisma.__lojaPrisma ??= createClient());
}
