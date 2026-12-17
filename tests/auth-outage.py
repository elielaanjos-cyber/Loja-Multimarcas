"""Autenticacao com o banco FORA. Orquestra tudo (PostgreSQL via pg_ctlcluster; adapte ao seu ambiente). Requer build feito."""
import os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright, expect
from safe_db import assert_local_db, clean_rate_limits, kill_listener
START = int(time.time()); ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
PORT = 3200; B = f"http://localhost:{PORT}"; EM = f"out-{int(time.time())}@example.test"; PW = "frase-longa-de-teste-42"
def _db_url():
    """Conexao do banco de teste: DATABASE_URL do ambiente ou do .env (nunca hardcoded)."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")):
            if line.startswith("DATABASE_URL="): url = line.split("=", 1)[1].strip().strip('"')
    if not url: raise SystemExit("Defina DATABASE_URL (ambiente ou .env) para rodar este teste.")
    return url
ENV = dict(os.environ, AUTH_SECRET="test-secret-outage")
fails = []
def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {detail}"))
    if not cond: fails.append(name)
def sh(cmd): return subprocess.run(cmd, shell=True, capture_output=True, text=True, env=ENV)
def psql(q): return subprocess.run(["psql", _db_url(), "-At", "-c", q], capture_output=True, text=True).stdout.strip()
# ATENCAO: este teste PARA e INICIA o servidor PostgreSQL (cenario "banco fora"). Isso derruba TODOS os bancos desse cluster
# enquanto durar. Por isso exige confirmacao explicita e permite adaptar o comando (Docker, outro cluster...).
PG_CTL = os.environ.get("PG_CTL_CMD", "pg_ctlcluster 16 main")  # ex.: "docker" nao serve direto; use um wrapper que aceite start|stop
if os.environ.get("CONFIRM_STOP_LOCAL_POSTGRES") != "1":
    raise SystemExit("Este teste PARA o PostgreSQL local (cluster inteiro). Defina CONFIRM_STOP_LOCAL_POSTGRES=1 para confirmar (e PG_CTL_CMD se nao for 'pg_ctlcluster 16 main').")
assert_local_db(_db_url(), "auth-outage")
def pg(action): sh(f"{PG_CTL} {action}"); time.sleep(3 if action == "start" else 2)
def start_server(log):
    kill_listener(PORT); time.sleep(1)  # so quem escuta a porta de teste; nunca outros servidores Next
    subprocess.Popen(f"cd '{ROOT}' && setsid nohup npx next start -p {PORT} > {log} 2>&1 < /dev/null &", shell=True, env=ENV); time.sleep(7)

pg("start"); start_server("/tmp/outage-a.log")
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(); pg_ = c.new_page(); pg_.goto(B + "/cadastro")
    pg_.get_by_label("Nome completo").fill("Pessoa Resiliente"); pg_.get_by_label("E-mail", exact=True).fill(EM)
    pg_.get_by_label("Senha", exact=True).fill(PW); pg_.get_by_label("Confirmar senha").fill(PW); pg_.get_by_role("button", name="Criar conta").click()
    pg_.get_by_text("Pronto! Enviamos um e-mail").wait_for()  # o cadastro nao entra sozinho: entra pelo login
    pg_.goto(B + "/login"); pg_.get_by_label("E-mail", exact=True).fill(EM); pg_.get_by_label("Senha", exact=True).fill(PW)
    pg_.get_by_role("button", name="Entrar").click(); pg_.wait_for_url("**/account")
    ck = next(x for x in c.cookies() if "session" in x["name"]); hdr = {"Cookie": f"{ck['name']}={ck['value']}"}
    check("preparo: usuario com sessao valida criado", True)

    pg("stop"); start_server("/tmp/outage-b.log")           # banco FORA + servidor FRIO
    print("--- banco fora, servidor frio, usuario COM cookie de sessao valido ---")
    def get(path, headers=None):
        t = time.time(); r = c.request.get(B + path, headers=headers, timeout=15000, max_redirects=0); return r.status, r.text(), time.time() - t
    st, body, dt = get("/", hdr)
    check("home com cookie: 200, resposta completa e rapida", st == 200 and "</html>" in body and dt < 5, f"{st} {dt:.1f}s")
    st, body, dt = get("/account", hdr)
    check("/account com cookie e banco fora: resposta COMPLETA (nao pendura)", "</html>" in body and dt < 8, f"{st} fechou em {dt:.1f}s")
    check("/account com banco fora mostra o aviso de indisponibilidade", "Não foi possível carregar" in body)
    check("/account com banco fora NAO manda o usuario ao login (banco fora != sessao invalida)", "/login?next" not in body and "NEXT_REDIRECT" not in body)
    check("/account com banco fora nao vaza dados nem e-mail", EM not in body)
    st, body, dt = get("/cart"); check("carrinho (localStorage) segue funcionando", st == 200 and "</html>" in body)
    r_anon = b.new_context().request.get(B + "/account", max_redirects=0); check("sem cookie (contexto limpo): proxy continua redirecionando ao login (307)", r_anon.status == 307 and "/login" in r_anon.headers.get("location", ""), f"{r_anon.status}")
    c2 = b.new_context(extra_http_headers=hdr); p2 = c2.new_page(); errs = []
    p2.on("response", lambda r: errs.append(r.status) if r.status >= 500 else None)
    p2.goto(B + "/account"); p2.wait_for_timeout(4000)
    check("navegador: permanece em /account com o aviso (sem redirecionar ao login)", "/account" in p2.url and "/login" not in p2.url and p2.get_by_text("Não foi possível carregar").count() >= 1, p2.url)
    check("navegador: cabecalho nao quebra e segue com 'Minha conta'", p2.locator("header a[aria-label^='Minha conta']").count() == 1)
    check("nenhuma resposta 5xx", not errs, str(errs)); c2.close()
    p3 = b.new_context().new_page(); p3.goto(B + "/login"); p3.get_by_label("E-mail", exact=True).fill(EM); p3.get_by_label("Senha", exact=True).fill(PW); p3.get_by_role("button", name="Entrar").click()
    try: expect(p3.get_by_text("Não foi possível concluir agora")).to_be_visible(timeout=10000); ok = True
    except Exception: ok = False
    check("login com banco fora: mensagem clara (sem travar, sem logar)", ok and "/login" in p3.url)
    log = open("/tmp/outage-b.log").read()
    check("log sem host/porta/senha/URL do banco", not re.search(r"127\.0\.0\.1|5432|postgresql://|Can't reach", log), re.findall(r".*(?:127\.0\.0\.1|5432).*", log)[:2].__repr__())

    print("--- banco volta, SEM reiniciar o servidor ---")
    pg("start")
    c4 = b.new_context(extra_http_headers=hdr); p4 = c4.new_page(); p4.goto(B + "/account")
    try: expect(p4.get_by_text(EM).first).to_be_visible(timeout=15000); rec = True
    except Exception: rec = False
    check("recuperacao: a MESMA sessao volta a funcionar e mostra a conta", rec and "/account" in p4.url, p4.url)
    check("recuperacao: falha nao ficou em cache (cabecalho volta a mostrar o nome)", p4.locator("header a[aria-label^='Minha conta (Pessoa']").count() == 1)
    b.close()
psql(f"delete from users where email='{EM}'")
clean_rate_limits(psql, ENV["AUTH_SECRET"], [EM], ["unknown", "127.0.0.1", "::1"], START)  # so as chaves desta execucao
kill_listener(PORT)
print(f"\nfalhas: {len(fails)}"); sys.exit(1 if fails else 0)
