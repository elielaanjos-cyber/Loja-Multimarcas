"""Salvaguardas compartilhadas pelos testes E2E em Python (espelha tests/helpers/safe-test-db.ts).

- assert_local_db: recusa rodar se o banco de destino não for um PostgreSQL LOCAL de desenvolvimento.
  Nunca imprime usuário/senha, só host, porta e nome do banco.
- clean_rate_limits: apaga SOMENTE as linhas de rate limit das identidades desta execução (chaves HMAC calculadas
  como em lib/auth/tokens.ts) criadas depois de `since`. Nunca faz `delete from auth_rate_limits` sem filtro.
- kill_listener: encerra só o processo que escuta a porta de teste (nunca `pkill next-server`, que mataria o seu `next dev`).
"""
import hashlib, hmac, os, re, subprocess, sys
from urllib.parse import parse_qs, unquote, urlsplit

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}

def assert_local_db(url, suite):
    if os.environ.get("NODE_ENV") == "production":
        raise SystemExit(f"[{suite}] RECUSADO: NODE_ENV=production.")
    urls = {"DATABASE_URL": url}
    if os.environ.get("DIRECT_URL"): urls["DIRECT_URL"] = os.environ["DIRECT_URL"]
    for name, raw in urls.items():
        parts = urlsplit(raw)
        host = parts.hostname or ""
        database = unquote(parts.path.lstrip("/")) or "(sem nome)"
        socket_dir = (parse_qs(parts.query).get("host") or [""])[0]
        label = f"{name} -> {host or '(socket local)'}{':' + str(parts.port) if parts.port else ''}/{database}"
        local = host in LOCAL_HOSTS or (not host and socket_dir.startswith("/"))
        if not local: raise SystemExit(f"[{suite}] RECUSADO: {label} - o host nao e local. Nada foi alterado.")
        if re.search("prod", database, re.I): raise SystemExit(f"[{suite}] RECUSADO: {label} - o nome do banco contem 'prod'.")
        print(f"[{suite}] banco de teste: {label}")

def rate_key(secret, purpose, value):
    return hmac.new(secret.encode(), f"{purpose}:{value}".encode(), hashlib.sha256).hexdigest()

def clean_rate_limits(psql, secret, emails, ips, since_epoch):
    """Remove só as chaves das identidades desta execução criadas desde `since_epoch`. Chaves sao hex (sem risco de injecao)."""
    keys = [rate_key(secret, p, e) for e in emails for p in ("login:email", "reset:email")]
    keys += [rate_key(secret, p, i) for i in ips for p in ("register:ip", "login:ip", "reset:ip", "reset-submit:ip", "verify-submit:ip")]
    if not keys: return
    quoted = ",".join(f"'{k}'" for k in keys)
    psql(f"delete from auth_rate_limits where key in ({quoted}) and \"createdAt\" >= to_timestamp({int(since_epoch)})")

def kill_listener(port):
    """Encerra apenas quem escuta `port` (lsof ou fuser). Sem nenhum dos dois, avisa em vez de matar processos por nome."""
    for cmd in (["lsof", "-ti", f"tcp:{port}"],):
        try:
            pids = subprocess.run(cmd, capture_output=True, text=True).stdout.split()
        except FileNotFoundError:
            pids = None
        if pids is not None:
            for pid in pids: subprocess.run(["kill", pid])
            return
    try:
        subprocess.run(["fuser", "-k", f"{port}/tcp"], capture_output=True)
    except FileNotFoundError:
        print(f"AVISO: instale lsof ou fuser; encerre manualmente o processo na porta {port}.", file=sys.stderr)
