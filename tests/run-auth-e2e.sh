#!/bin/sh
# E2E de autenticação: SMTP local + servidor de produção (porta 3100) + Playwright. Requer build feito e PostgreSQL no ar.
cd "$(dirname "$0")/.." || exit 2
rm -rf /tmp/mail-sink; mkdir -p /tmp/mail-sink
node tests/smtp-sink.mjs 2525 /tmp/mail-sink & SINK=$!
export AUTH_SECRET=test-secret-e2e  # o Python usa o mesmo segredo para limpar so as chaves de rate limit desta execucao
SMTP_URL="smtp://127.0.0.1:2525/?ignoreTLS=true" MAIL_FROM="MINHA LOJA <nao-responda@example.test>" \
  npx next start -p 3100 >/tmp/auth-e2e-server.log 2>&1 & SRV=$!
sleep 7
BASE=http://localhost:3100 ${PYTHON:-python3} tests/auth-e2e.py; CODE=$?
kill $SINK $SRV 2>/dev/null
# encerra so quem escuta a porta 3100 (nunca `pkill next-server`, que mataria o seu `next dev` ou outros servidores)
if command -v lsof >/dev/null 2>&1; then PIDS=$(lsof -ti tcp:3100 2>/dev/null); [ -n "$PIDS" ] && kill $PIDS 2>/dev/null
elif command -v fuser >/dev/null 2>&1; then fuser -k 3100/tcp >/dev/null 2>&1
else echo "AVISO: instale lsof ou fuser; encerre manualmente o processo na porta 3100." >&2; fi
exit $CODE
