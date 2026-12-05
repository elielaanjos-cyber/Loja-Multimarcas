#!/bin/sh
# Slugs inexistentes e queda do banco. Requer servidor de producao em :3000 (npm run build && npm start)
# e PostgreSQL controlavel por `pg_ctlcluster 16 main start|stop` (adapte: docker stop/start, etc.).
# Para o cenario "servidor frio", reinicie o servidor com o banco fora antes de rodar a parte B.
B=${BASE:-http://localhost:3000}; T=$(date +%s); fail=0
st() { curl -s -m 20 -o /tmp/outage_body.html -w "%{http_code}" "$1"; }
ck() { if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 (esperado $3, obtido $2)"; fail=1; fi; }
if [ "$1" = "up" ]; then
  for s in products categories brands info; do ck "banco no ar: /$s/<inedito> = 404" "$(st $B/$s/x-$T-$s)" 404; done
  ck "malformado = 404" "$(st "$B/products/%E0%A4%A")" 404
  for u in /products/whey-protein-isolado-max-titanium /categories/creatina /brands/dark-lab /info/sobre-nos; do ck "valido $u = 200" "$(st $B$u)" 200; done
elif [ "$1" = "down" ]; then
  for s in products categories brands; do
    code=$(st $B/$s/y-$T-$s)
    ck "banco fora: /$s/<inexistente> NAO e 404" "$([ "$code" = 404 ] && echo 404 || echo nao404)" nao404
    ck "banco fora: /$s mostra UI de erro" "$(grep -c 'Não foi possível carregar' /tmp/outage_body.html | sed 's/^[1-9].*/1/')" 1
    ck "banco fora: /$s tem noindex" "$(grep -c 'name="robots" content="noindex' /tmp/outage_body.html | sed 's/^[1-9].*/1/')" 1
    ck "banco fora: /$s resposta completa (</html>)" "$(grep -c '</html>' /tmp/outage_body.html)" 1
  done
  ck "banco fora: malformado segue 404 (nao depende do banco)" "$(st "$B/products/%E0%A4%A")" 404
  ck "banco fora: pagina valida pre-renderizada = 200" "$(st $B/products/whey-protein-isolado-max-titanium)" 200
else echo "uso: outage.sh up|down"; exit 2; fi
exit $fail
