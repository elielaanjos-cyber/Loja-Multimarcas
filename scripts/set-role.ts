/**
 * Define o papel de um usuário (CUSTOMER | ADMIN). Uso:  npm run user:role -- email@exemplo.com ADMIN
 * Não há tela para isso: é uma operação deliberada de quem tem acesso ao banco. Um ADMIN só usa o painel depois de
 * confirmar o e-mail e ativar a verificação em duas etapas (Minha conta > Segurança): o painel leva até lá.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const [email, role] = process.argv.slice(2);
if (!email || (role !== "ADMIN" && role !== "CUSTOMER")) {
  console.error("Uso: npm run user:role -- <email> <ADMIN|CUSTOMER>");
  process.exit(2);
}
const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Defina DIRECT_URL (ou DATABASE_URL).");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
prisma.user
  .update({ where: { email: email.trim().toLowerCase() }, data: { role } })
  .then((u) => console.log(`OK: ${u.email} agora é ${u.role}.`))
  .catch((e) => { console.error(e.code === "P2025" ? "Usuário não encontrado." : `Falha: ${(e as Error).name}`); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
