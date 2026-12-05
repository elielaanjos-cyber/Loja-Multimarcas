/**
 * Trava de segurança das suítes de integração: elas ESCREVEM no banco (e algumas alteram temporariamente registros do seed).
 * Só rodam contra um PostgreSQL LOCAL de desenvolvimento. Confere DATABASE_URL e, quando definida, DIRECT_URL
 * (o seed e o CLI do Prisma usam DIRECT_URL, que pode apontar para outro banco, inclusive remoto).
 *
 * Nunca imprime usuário, senha ou a URL completa: só host, porta e nome do banco.
 * Para permitir outro host de desenvolvimento (ex.: um contêiner Docker com nome próprio), inclua-o em LOCAL_HOSTS abaixo,
 * de propósito e em código revisado: não existe variável de ambiente que desligue a trava.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function describe(name: string, raw: string): { ok: boolean; reason?: string; label: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    // `new URL` recusa host vazio com usuário (postgresql://user@/db?host=/var/run/postgresql), forma válida de socket Unix.
    const socket = /^postgres(?:ql)?:\/\/[^@/]*@\/([^?]*)\?(?:.*&)?host=(\/[^&]*)/.exec(raw);
    if (socket) {
      const database = decodeURIComponent(socket[1]) || "(sem nome)";
      const label = `${name} → (socket local)/${database}`;
      return /prod/i.test(database) ? { ok: false, reason: 'o nome do banco contém "prod"', label } : { ok: true, label };
    }
    return { ok: false, reason: "não é uma URL válida", label: `${name} (formato inválido)` };
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, "")) || "(sem nome)";
  const socketDir = url.searchParams.get("host"); // postgres://user@/db?host=/var/run/postgresql
  const host = url.hostname || (socketDir?.startsWith("/") ? "(socket local)" : "(vazio)");
  const label = `${name} → ${host}${url.port ? `:${url.port}` : ""}/${database}`;
  const isLocal = LOCAL_HOSTS.has(url.hostname) || (!url.hostname && !!socketDir?.startsWith("/"));
  if (!isLocal) return { ok: false, reason: "o host não é local", label };
  if (/prod/i.test(database)) return { ok: false, reason: 'o nome do banco contém "prod"', label };
  return { ok: true, label };
}

/** Encerra o processo (exit 2) se o banco de destino não for local de desenvolvimento. */
export function assertLocalTestDatabase(suite: string): void {
  if (process.env.NODE_ENV === "production") {
    console.error(`[${suite}] RECUSADO: NODE_ENV=production. Suítes de integração escrevem no banco.`);
    process.exit(2);
  }
  const targets = (["DATABASE_URL", "DIRECT_URL"] as const).flatMap((name) => {
    const value = process.env[name];
    return value ? [describe(name, value)] : [];
  });
  if (targets.length === 0) {
    console.error(`[${suite}] RECUSADO: defina DATABASE_URL (banco local de desenvolvimento) no .env.`);
    process.exit(2);
  }
  const rejected = targets.filter((t) => !t.ok);
  if (rejected.length) {
    for (const t of rejected) console.error(`[${suite}] RECUSADO: ${t.label} — ${t.reason}.`);
    console.error(`[${suite}] Nada foi alterado. Aponte DATABASE_URL/DIRECT_URL para o PostgreSQL local de desenvolvimento.`);
    process.exit(2);
  }
  console.log(`[${suite}] banco de teste: ${targets.map((t) => t.label).join(" | ")}`);
}
