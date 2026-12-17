/**
 * Desliga a verificação em duas etapas de uma conta (celular perdido e sem códigos de recuperação) e derruba
 * todas as sessões dela. Uso:  npm run user:2fa-reset -- email@exemplo.com
 * É uma operação deliberada de quem tem acesso ao banco. A pessoa entra só com a senha e, se for ADMIN, o painel
 * pede para ativar a verificação de novo antes de abrir.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const [email] = process.argv.slice(2);
if (!email) {
  console.error("Uso: npm run user:2fa-reset -- <email>");
  process.exit(2);
}
const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Defina DIRECT_URL (ou DATABASE_URL).");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const target = email.trim().toLowerCase();
prisma.user
  .update({
    where: { email: target },
    data: { totpSecretEnc: null, totpPendingEnc: null, totpEnabledAt: null, totpLastStep: null, recoveryCodeHashes: [], sessions: { deleteMany: {} } },
  })
  .then((u) => console.log(`OK: verificação em duas etapas desligada para ${u.email}; todas as sessões encerradas.`))
  .catch((e) => { console.error(e.code === "P2025" ? "Usuário não encontrado." : `Falha: ${(e as Error).name}`); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
