import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Configuração da CLI do Prisma 7 (migrate, generate, seed).
 * A CLI usa a conexão DIRETA (DIRECT_URL): migrações não devem passar por pooler em modo transação.
 * O app, em runtime, usa DATABASE_URL (pooler) via adapter — ver lib/db.ts.
 * `url` é opcional para que `prisma generate` funcione em CI sem segredos.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
