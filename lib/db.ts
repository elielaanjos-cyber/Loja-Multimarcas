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

const LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", ""]);

/**
 * Criptografia (TLS) da conexão com o banco. Sem isso o driver `pg` conecta SEM criptografia e dados de clientes e
 * hashes de senha trafegam abertos pela internet até o Supabase.
 *  - Banco local (localhost/socket): nada muda.
 *  - A URL já diz `sslmode=`/`ssl=`: a URL manda (exceto `sslmode=disable` para banco remoto em produção: recusado).
 *  - DATABASE_SSL_CA definido (certificado do Supabase em Settings > Database > SSL Configuration): criptografa E
 *    confere o certificado do servidor (proteção completa).
 *  - Senão: criptografa sem conferir o certificado (protege contra quem só escuta a rede) e avisa no log.
 */
export function databaseSsl(connectionString: string, env: Record<string, string | undefined> = process.env) {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return undefined; // formatos sem host (socket Unix) são sempre locais
  }
  if (LOCAL_DB_HOSTS.has(url.hostname)) return undefined;
  const mode = url.searchParams.get("sslmode");
  if (mode === "disable" && env.NODE_ENV === "production") {
    throw new CatalogUnavailableError("DATABASE_URL usa sslmode=disable com um banco remoto: conexão sem criptografia é recusada em produção.");
  }
  if (mode || url.searchParams.has("ssl")) return undefined;
  const ca = env.DATABASE_SSL_CA?.trim();
  if (ca) return { ca: ca.replace(/\\n/g, "\n"), rejectUnauthorized: true };
  if (env.NODE_ENV === "production" && !warnedNoCa) {
    warnedNoCa = true;
    console.warn("[db] Conexão criptografada, mas sem conferir o certificado do servidor. Defina DATABASE_SSL_CA (ver README).");
  }
  return { rejectUnauthorized: false };
}
let warnedNoCa = false;

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new CatalogUnavailableError(
      "DATABASE_URL não está definida. Copie .env.example para .env e preencha a conexão do PostgreSQL.",
    );
  }
  const adapter = new PrismaPg({
    connectionString,
    ssl: databaseSsl(connectionString),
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
