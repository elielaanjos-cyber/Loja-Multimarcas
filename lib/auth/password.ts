import "server-only";
import { hash, verify } from "@node-rs/argon2";
import type { Algorithm } from "@node-rs/argon2";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/constants";

/** Argon2id com os parâmetros mínimos recomendados pela OWASP (19 MiB, 2 passes, 1 thread). */
const OPTIONS = { algorithm: 2 as Algorithm, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

/** O servidor está com cálculos de senha demais na fila: a tentativa é recusada (como "muitas tentativas"). */
export class PasswordBusyError extends Error {
  readonly name = "PasswordBusyError";
}

/**
 * Cada cálculo Argon2 usa ~19 MB de memória e CPU. Sem limite, uma enxurrada de logins/cadastros derruba o servidor.
 * No máximo ARGON2_MAX_CONCURRENCY (padrão 4) ao mesmo tempo por instância; até ARGON2_MAX_QUEUE (padrão 32) esperam
 * na fila; além disso, recusa na hora (PasswordBusyError).
 */
const MAX_ACTIVE = Math.max(1, Number(process.env.ARGON2_MAX_CONCURRENCY) || 4);
const MAX_QUEUE = Math.max(0, Number(process.env.ARGON2_MAX_QUEUE) || 32);
let active = 0;
const queue: (() => void)[] = [];

async function limited<T>(work: () => Promise<T>): Promise<T> {
  if (active >= MAX_ACTIVE) {
    if (queue.length >= MAX_QUEUE) throw new PasswordBusyError("Fila de verificação de senha cheia.");
    await new Promise<void>((resolve) => queue.push(resolve));
  } else {
    active++;
  }
  try {
    return await work();
  } finally {
    const next = queue.shift();
    if (next) next(); // a vaga passa direto para o próximo da fila
    else active--;
  }
}

export const hashPassword = (password: string) => limited(() => hash(password, OPTIONS));

/** Falha como `false` (hash malformado, etc.); só `PasswordBusyError` propaga. Os parâmetros são lidos do próprio hash. */
export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return limited(async () => {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  });
}

let dummyHash: Promise<string> | undefined;
// O hash fictício é calculado uma vez, fora da fila (não pode ser recusado por PasswordBusyError).
/** Gasta o mesmo tempo de uma verificação real, para que "usuário inexistente" não seja distinguível pelo tempo. */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hash("senha-ficticia-para-igualar-o-tempo", OPTIONS);
  await verifyPassword(await dummyHash, password);
}

// Lista curta de senhas muito comuns (>= 10 caracteres). Complementa o comprimento mínimo; não há regras de composição artificiais.
const COMMON = new Set(
  [
    "1234567890", "12345678910", "123456789012", "0123456789", "0987654321", "1111111111", "0000000000", "1234512345",
    "password12", "password123", "password1234", "passw0rd123", "qwertyuiop", "qwerty1234", "qwerty12345", "qwertyuiop123",
    "abcdefghij", "abcd123456", "abc1234567", "iloveyou12", "iloveyou123", "welcome123", "welcome1234", "letmein123",
    "senha12345", "senha123456", "senhasenha", "minhasenha", "minhasenha1", "minhasenha123", "mudar12345", "mudar123456",
    "brasil2020", "brasil2024", "brasil2025", "brasil123", "brasileiro", "flamengo10", "flamengo123", "corinthians",
    "palmeiras1", "saopaulo12", "gabriel123", "mariana123", "123mudar", "1q2w3e4r5t", "1qaz2wsx3edc", "q1w2e3r4t5",
    "administrador", "administrator", "admin12345", "admin123456", "trocar123", "mudarsenha", "suplementos", "minhaloja123",
  ].map((p) => p.toLowerCase()),
);

/** Mensagem de erro (pt-BR) se a senha for inaceitável, ou null. `context` evita senhas derivadas dos dados da conta. */
export function passwordPolicyError(password: string, context: { email?: string; name?: string } = {}): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  if (password.length > PASSWORD_MAX_LENGTH) return `A senha deve ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`;
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return "Esta senha é muito comum. Escolha outra.";
  if (new Set(lower).size <= 2) return "A senha não pode ser formada por poucos caracteres repetidos.";
  const local = context.email?.split("@")[0] ?? "";
  if (local.length >= 4 && lower.includes(local.toLowerCase())) return "A senha não pode conter o seu e-mail.";
  const first = context.name?.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (first.length >= 4 && lower === first) return "A senha não pode ser o seu nome.";
  return null;
}
