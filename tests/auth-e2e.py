"""E2E de autenticação (navegador real, build de produção, SMTP local). Rodar via tests/run-auth-e2e.sh"""
import base64, glob, hashlib, hmac as hmaclib, os, re, struct, subprocess, sys, time
from playwright.sync_api import sync_playwright, expect
from safe_db import assert_local_db, clean_rate_limits

BASE = os.environ.get("BASE", "http://localhost:3100")
RUN = str(int(time.time()))
START = int(time.time())  # a limpeza so remove linhas de rate limit criadas a partir daqui
EMAIL = f"e2e-{RUN}@example.test"; PW = "frase-longa-de-teste-42"; PW2 = "outra-frase-longa-77"; PW3 = "terceira-frase-longa-9"
fails = []
def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {detail}")); 
    if not cond: fails.append(name)
def _db_url():
    """Conexao do banco de teste: DATABASE_URL do ambiente ou do .env (nunca hardcoded)."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")):
            if line.startswith("DATABASE_URL="): url = line.split("=", 1)[1].strip().strip('"')
    if not url: raise SystemExit("Defina DATABASE_URL (ambiente ou .env) para rodar este teste.")
    return url
def psql(q):
    r = subprocess.run(["psql", _db_url(), "-At", "-c", q], capture_output=True, text=True)
    return r.stdout.strip()
assert_local_db(_db_url(), "auth-e2e")  # recusa banco nao local ANTES de qualquer escrita
def fill(page, label, value, exact=True): page.get_by_label(label, exact=exact).fill(value)
def last_mail():
    files = sorted(glob.glob("/tmp/mail-sink/*.eml"), key=lambda f: int(os.path.basename(f).split(".")[0]))
    if not files: return None
    raw = open(files[-1], encoding="utf-8", errors="replace").read()
    return re.sub(r"=([0-9A-F]{2})", lambda m: chr(int(m.group(1), 16)), re.sub(r"=\r?\n", "", raw))
def mail_count(): return len(glob.glob("/tmp/mail-sink/*.eml"))
def wait_mail(n, timeout=10):
    """Espera o n-esimo e-mail chegar ao SMTP local (o envio acontece depois da resposta)."""
    for _ in range(timeout * 4):
        if mail_count() >= n: return last_mail() or ""
        time.sleep(0.25)
    return ""
def totp(secret_b32, offset=0):
    """Codigo TOTP (RFC 6238, SHA1, 6 digitos, 30 s), igual ao do app autenticador."""
    key = base64.b32decode(secret_b32.replace(" ", "").upper() + "=" * (-len(secret_b32.replace(" ", "")) % 8))
    mac = hmaclib.new(key, struct.pack(">Q", int(time.time() // 30) + offset), hashlib.sha1).digest()
    o = mac[-1] & 0x0F
    return str((struct.unpack(">I", mac[o:o + 4])[0] & 0x7FFFFFFF) % 1_000_000).zfill(6)
def header_label(page, expect_text=None, timeout=6000):
    """Rotulo do item de conta. O trecho dinamico (sessao) chega por streaming: espera ate estabilizar no valor esperado."""
    loc = page.locator("header a[aria-label^='Minha conta'], header a[aria-label^='Entrar']").first
    deadline = time.time() + timeout / 1000
    while True:
        label = loc.get_attribute("aria-label")
        if expect_text is None and label not in ("Minha conta",) or label == expect_text or time.time() > deadline: return label
        time.sleep(0.1)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(locale="pt-BR", viewport={"width": 1280, "height": 900}); page = ctx.new_page()
    console_errors = []; page.on("console", lambda m: console_errors.append(m.text[:120]) if m.type == "error" else None)
    server_errors = []; page.on("response", lambda r: server_errors.append(f"{r.status} {r.request.method} {r.url.replace(BASE, '')[:90]}") if r.status >= 500 else None)

    # --- visitante ---
    page.goto(BASE + "/account"); page.wait_for_url("**/login?next=%2Faccount")
    check("visitante em /account vai para /login?next=/account", "/login" in page.url and "next=%2Faccount" in page.url, page.url)
    page.goto(BASE + "/"); page.wait_for_load_state("load")
    check("cabecalho de visitante oferece 'Entrar'", header_label(page, "Entrar ou criar conta") == "Entrar ou criar conta", str(header_label(page)))
    check("pagina inicial continua com conteudo (SEO) no HTML", "Produtos mais vendidos" in page.content())

    # --- cadastro: validacoes ---
    page.goto(BASE + "/cadastro")
    fill(page, "Nome completo", "Maria da Silva"); fill(page, "E-mail", EMAIL); fill(page, "Senha", "curta"); fill(page, "Confirmar senha", "outra")
    page.get_by_role("button", name="Criar conta").click()
    expect(page.get_by_text("A senha deve ter pelo menos 10 caracteres.")).to_be_visible()
    check("cadastro invalido: erros por campo e confirmacao divergente", page.get_by_text("As senhas não conferem.").count() == 1)
    check("cadastro invalido: nome e e-mail repovoados, senha NAO", page.get_by_label("E-mail", exact=True).input_value() == EMAIL and page.get_by_label("Senha", exact=True).input_value() == "")
    fill(page, "Senha", "senha123456"); fill(page, "Confirmar senha", "senha123456"); page.get_by_role("button", name="Criar conta").click()
    expect(page.get_by_text("Esta senha é muito comum. Escolha outra.")).to_be_visible()
    check("senha comum e recusada", True)

    # --- cadastro ok: NAO entra sozinho; pede para confirmar o e-mail ---
    fill(page, "Senha", PW); fill(page, "Confirmar senha", PW); page.get_by_role("button", name="Criar conta").click()
    expect(page.get_by_text("Pronto! Enviamos um e-mail")).to_be_visible(); msg_new = page.get_by_role("status").inner_text()
    check("cadastro cria a conta sem entrar (sem cookie de sessao)", not any("session" in c["name"] and c["value"] for c in ctx.cookies()))
    check("cadastro NAO vira ADMIN nem confirma o e-mail sozinho", psql(f"select role||'|'||coalesce(\"emailVerifiedAt\"::text,'null') from users where email='{EMAIL}'") == "CUSTOMER|null")
    mail = wait_mail(1); m = re.search(r"https?://[^\s]+/verificar-email\?token=[\w%.\-]+", mail)
    check("e-mail de confirmacao chega com o link", bool(m) and f"To: {EMAIL}" in mail, mail[:300])
    # Cadastro com o MESMO e-mail: mesma resposta na tela; o dono recebe so um aviso (nada e criado)
    page.goto(BASE + "/cadastro"); fill(page, "Nome completo", "Outra Pessoa"); fill(page, "E-mail", EMAIL); fill(page, "Senha", PW2); fill(page, "Confirmar senha", PW2)
    page.get_by_role("button", name="Criar conta").click(); expect(page.get_by_text("Pronto! Enviamos um e-mail")).to_be_visible()
    check("cadastro de e-mail existente: MESMA mensagem (nao revela quem e cliente)", page.get_by_role("status").inner_text() == msg_new)
    dup = wait_mail(2)
    check("dono do e-mail recebe aviso 'voce ja tem uma conta'", "tentou criar uma conta" in dup and f"To: {EMAIL}" in dup, dup[:300])
    link = m.group(0).replace("http://localhost:3000", BASE) if m else BASE + "/verificar-email"
    page.goto(link); page.get_by_role("button", name="Confirmar meu e-mail").click(); page.wait_for_url("**/login?verificado=1")
    check("link confirma o e-mail e leva ao login", psql(f"select \"emailVerifiedAt\" is not null from users where email='{EMAIL}'") == "t")
    fill(page, "E-mail", EMAIL); fill(page, "Senha", PW); page.get_by_role("button", name="Entrar").click()
    page.wait_for_url("**/account"); expect(page.get_by_role("heading", name="Minha conta")).to_be_visible()
    check("depois de confirmar, entra e abre /account", page.get_by_text(EMAIL).count() >= 1)
    check("cabecalho mostra 'Olá, Maria'", header_label(page) == "Minha conta (Maria da Silva)", str(header_label(page)))
    check("senha gravada como Argon2id (nunca em claro)", psql(f"select left(\"passwordHash\",9) from users where email='{EMAIL}'") == "$argon2id" and PW not in psql(f"select \"passwordHash\" from users where email='{EMAIL}'"))

    # --- cookie ---
    ck = next((c for c in ctx.cookies() if "session" in c["name"]), None)
    check("cookie de sessao existe com prefixo __Host-", ck is not None and ck["name"] == "__Host-session", str(ck and ck["name"]))
    if ck:
        check("cookie: HttpOnly + Secure + SameSite=Lax + Path=/", ck["httpOnly"] and ck["secure"] and ck["sameSite"] == "Lax" and ck["path"] == "/", str(ck))
        days = (ck["expires"] - time.time()) / 86400
        check("cookie: expira em ~30 dias", 29 <= days <= 31, f"{days:.1f} dias")
        check("cookie invisivel ao JavaScript (document.cookie)", "session" not in page.evaluate("document.cookie"))
        check("banco guarda so o SHA-256 do token (nao o token)", psql(f"select count(*) from sessions where \"tokenHash\"='{hashlib.sha256(ck['value'].encode()).hexdigest()}'") == "1" and psql(f"select count(*) from sessions where \"tokenHash\"='{ck['value']}'") == "0")

    # --- persistencia ---
    page.reload(); page.wait_for_load_state("load")
    check("sessao sobrevive a reload", page.url.endswith("/account") and page.get_by_text(EMAIL).count() >= 1)
    page.goto(BASE + "/products"); page.goto(BASE + "/")
    check("sessao sobrevive a navegacao (cabecalho em outra pagina)", header_label(page, "Minha conta (Maria da Silva)") == "Minha conta (Maria da Silva)", str(header_label(page)))
    page.goto(BASE + "/login"); page.wait_for_url("**/account")
    check("logado em /login e redirecionado para /account", True)

    # --- segunda sessao (outro dispositivo) para provar revogacao ---
    ctx2 = b.new_context(locale="pt-BR"); page2 = ctx2.new_page(); page2.goto(BASE + "/login")
    fill(page2, "E-mail", EMAIL); fill(page2, "Senha", PW); page2.get_by_role("button", name="Entrar").click(); page2.wait_for_url("**/account")
    check("segunda sessao (outro dispositivo) entra", psql(f"select count(*) from sessions s join users u on u.id=s.\"userId\" where u.email='{EMAIL}'") == "2")

    # --- editar dados ---
    page.goto(BASE + "/account/dados")
    fill(page, "Nome completo", "Maria Souza"); fill(page, "Telefone (opcional)", "(11) 91234-5678"); page.get_by_role("button", name="Salvar alterações").click()
    expect(page.get_by_text("Dados atualizados.")).to_be_visible()
    check("dados pessoais atualizados e telefone guardado so com digitos", psql(f"select name||'|'||phone from users where email='{EMAIL}'") == "Maria Souza|11912345678")
    page.wait_for_timeout(300)
    check("cabecalho reflete o novo nome sem sair", header_label(page) == "Minha conta (Maria Souza)", str(header_label(page)))
    for path in ("/products/whey-protein-isolado-max-titanium", "/brands/dark-lab", "/categories/creatina", "/info/sobre-nos"):
        rr = page.request.get(BASE + path); check(f"apos revalidatePath, {path} segue 200 (regressao do 500 de regeneracao)", rr.status == 200, str(rr.status))
    page.goto(BASE + "/account/dados")
    fill(page, "Telefone (opcional)", "123"); page.get_by_role("button", name="Salvar alterações").click()
    expect(page.get_by_text("Informe o telefone com DDD")).to_be_visible(); check("telefone invalido recusado", True)

    # --- trocar senha ---
    page.goto(BASE + "/account/senha")
    fill(page, "Senha atual", "errada-errada-1"); fill(page, "Nova senha", PW2); fill(page, "Confirmar nova senha", PW2); page.get_by_role("button", name="Alterar senha").click()
    expect(page.get_by_text("A senha atual está incorreta.")).to_be_visible(); check("troca de senha exige a senha atual correta", True)
    fill(page, "Senha atual", PW); fill(page, "Nova senha", PW2); fill(page, "Confirmar nova senha", PW2); page.get_by_role("button", name="Alterar senha").click()
    expect(page.get_by_text("Senha alterada.")).to_be_visible(); check("senha alterada com sucesso", True)
    check("sessao atual continua valida apos trocar a senha", page.goto(BASE + "/account").url.endswith("/account"))
    page2.goto(BASE + "/account"); page2.wait_for_url("**/login**")
    check("OUTRO dispositivo foi desconectado ao trocar a senha", "/login" in page2.url, page2.url)

    # --- sair ---
    page.get_by_role("button", name="Sair", exact=True).click(); page.wait_for_url(BASE + "/")
    check("logout volta para a home e o cabecalho vira 'Entrar'", header_label(page, "Entrar ou criar conta") == "Entrar ou criar conta", str(header_label(page)))
    check("cookie removido e sessao apagada no banco", not any("session" in c["name"] and c["value"] for c in ctx.cookies()) and psql(f"select count(*) from sessions s join users u on u.id=s.\"userId\" where u.email='{EMAIL}'") == "0")
    page.goto(BASE + "/account"); page.wait_for_url("**/login**"); check("apos sair, /account exige login de novo", True)
    if ck:
        ctx3 = b.new_context()
        hdr = {"Cookie": f"{ck['name']}={ck['value']}"}
        body = ctx3.request.get(BASE + "/account/dados", headers=hdr).text()
        check("replay do token revogado (HTTP puro): NENHUM dado do usuario na resposta", EMAIL not in body and "Maria" not in body and "Salvar alterações" not in body and "NEXT_REDIRECT" in body)
        ctx3.close(); ctx3b = b.new_context(extra_http_headers=hdr); p3 = ctx3b.new_page(); p3.goto(BASE + "/account/dados"); p3.wait_for_url("**/login**", timeout=8000)
        check("replay do token revogado (navegador): termina no login", "/login" in p3.url, p3.url); ctx3b.close()

    # --- login: erros, next seguro, limitacao ---
    page.goto(BASE + "/login?next=//evil.com")
    fill(page, "E-mail", EMAIL); fill(page, "Senha", PW); page.get_by_role("button", name="Entrar").click()
    expect(page.get_by_text("E-mail ou senha incorretos.")).to_be_visible(); msg_known = page.locator("form [role='alert']").inner_text()
    fill(page, "E-mail", f"ninguem-{RUN}@example.test"); fill(page, "Senha", PW); page.get_by_role("button", name="Entrar").click()
    page.wait_for_timeout(600); msg_ghost = page.locator("form [role='alert']").inner_text()
    check("login: mensagem IGUAL para senha antiga e e-mail inexistente", msg_known == msg_ghost == "E-mail ou senha incorretos.", f"{msg_known!r} / {msg_ghost!r}")
    page.goto(BASE + "/login?next=//evil.com"); fill(page, "E-mail", EMAIL); fill(page, "Senha", PW2); page.get_by_role("button", name="Entrar").click()
    page.wait_for_url(re.compile(r".*/account$")); check("login com next malicioso cai em /account (sem open redirect)", page.url.startswith(BASE) and page.url.endswith("/account"), page.url)
    page.goto(BASE + "/account/dados"); page.get_by_role("button", name="Sair", exact=True).click(); page.wait_for_url(BASE + "/")
    page.goto(BASE + "/login?next=%2Faccount%2Fdados"); fill(page, "E-mail", EMAIL); fill(page, "Senha", PW2); page.get_by_role("button", name="Entrar").click()
    page.wait_for_url("**/account/dados"); check("login respeita next interno (/account/dados)", True)
    page.get_by_role("button", name="Sair", exact=True).click(); page.wait_for_url(BASE + "/")

    # --- recuperacao de senha por e-mail (SMTP real) ---
    n_before = mail_count()
    page.goto(BASE + "/esqueci-senha"); fill(page, "E-mail da conta", f"ninguem-{RUN}@example.test"); page.get_by_role("button", name="Enviar link").click()
    expect(page.get_by_text("Se existir uma conta com este e-mail")).to_be_visible(); generic_ghost = page.get_by_role("status").inner_text()
    time.sleep(1); n_after_ghost = mail_count() - n_before
    page.goto(BASE + "/esqueci-senha"); fill(page, "E-mail da conta", EMAIL); page.get_by_role("button", name="Enviar link").click()
    expect(page.get_by_text("Se existir uma conta com este e-mail")).to_be_visible(); generic_known = page.get_by_role("status").inner_text()
    check("recuperacao: resposta IGUAL para e-mail existente e inexistente", generic_ghost == generic_known)
    for _ in range(20):
        if mail_count() > n_before + n_after_ghost: break
        time.sleep(0.5)
    check("recuperacao: e-mail so foi enviado para a conta existente", n_after_ghost == 0 and mail_count() == n_before + 1, f"{n_after_ghost} / {mail_count() - n_before}")
    mail = last_mail() or ""; m = re.search(r"https?://[^\s]+/redefinir-senha\?token=[\w%.\-]+", mail)
    check("e-mail traz o link de redefinicao, destinatario e remetente corretos", bool(m) and f"To: {EMAIL}" in mail and "nao-responda@example.test" in mail, mail[:300])
    link = m.group(0).replace("http://localhost:3000", BASE) if m else BASE + "/redefinir-senha"
    check("token do link nao esta em claro no banco", m is not None and psql(f"select count(*) from password_reset_tokens where \"tokenHash\"='{re.search(r'token=([^&\\s]+)', link).group(1)}'") == "0")
    # sessao previa em outro dispositivo cai com a redefinicao
    page2.goto(BASE + "/login"); fill(page2, "E-mail", EMAIL); fill(page2, "Senha", PW2); page2.get_by_role("button", name="Entrar").click(); page2.wait_for_url("**/account")
    page.goto(link); expect(page.get_by_role("heading", name="Redefinir senha")).to_be_visible()
    check("pagina de redefinicao nao vaza o token pelo Referer (no-referrer)", page.locator('meta[name="referrer"]').get_attribute("content") == "no-referrer")
    fill(page, "Nova senha", "senha123456"); fill(page, "Confirmar nova senha", "senha123456"); page.get_by_role("button", name="Redefinir senha").click()
    expect(page.get_by_text("Esta senha é muito comum")).to_be_visible(); check("redefinicao aplica a politica de senha (e nao consome o link)", True)
    fill(page, "Nova senha", PW3); fill(page, "Confirmar nova senha", PW3); page.get_by_role("button", name="Redefinir senha").click()
    page.wait_for_url("**/login?reset=1"); expect(page.get_by_text("Senha redefinida.")).to_be_visible(); check("redefinicao conclui e volta ao login com aviso", True)
    page2.goto(BASE + "/account"); page2.wait_for_url("**/login**"); check("redefinir senha derruba as sessoes de outros dispositivos", "/login" in page2.url)
    page.goto(link); fill(page, "Nova senha", PW); fill(page, "Confirmar nova senha", PW); page.get_by_role("button", name="Redefinir senha").click()
    expect(page.get_by_text("inválido ou expirou")).to_be_visible(); check("link de redefinicao e de uso unico", True)
    page.goto(BASE + "/login"); fill(page, "E-mail", EMAIL); fill(page, "Senha", PW2); page.get_by_role("button", name="Entrar").click(); expect(page.get_by_text("E-mail ou senha incorretos.")).to_be_visible()
    fill(page, "E-mail", EMAIL); fill(page, "Senha", PW3); page.get_by_role("button", name="Entrar").click(); page.wait_for_url("**/account")
    check("senha antiga deixa de funcionar e a nova entra", True)
    page.goto(BASE + "/redefinir-senha"); expect(page.get_by_role("heading", name="Link inválido")).to_be_visible(); check("redefinir sem token mostra 'Link inválido'", True)

    # --- CSRF: replay fiel da requisicao real de login, trocando so a Origin ---
    ctx5 = b.new_context(); p5 = ctx5.new_page(); captured = []
    p5.on("request", lambda r: captured.append(r) if r.method == "POST" and r.url.endswith("/login") else None)
    p5.goto(BASE + "/login"); fill(p5, "E-mail", EMAIL); fill(p5, "Senha", PW3); p5.get_by_role("button", name="Entrar").click(); p5.wait_for_url("**/account")
    real = captured[0]; hdrs = {k: v for k, v in real.all_headers().items() if k.lower() not in ("cookie", "host", "content-length", "connection")}; body = real.post_data_buffer
    def replay(origin):
        h = dict(hdrs, origin=origin, referer=origin + "/login"); c = b.new_context()
        r = c.request.post(BASE + "/login", headers=h, data=body, max_redirects=0); cookies = [x for x in r.headers_array if x["name"].lower() == "set-cookie"]; c.close()
        return r.status, any("session" in x["value"] for x in cookies)
    sess = lambda: int(psql(f"select count(*) from sessions s join users u on u.id=s.\"userId\" where u.email='{EMAIL}'"))
    n0 = sess(); st_ok, cookie_ok = replay(BASE); n1 = sess()
    check("CSRF (controle): o replay com a Origin LEGITIMA autentica (prova que o teste e valido)", cookie_ok and n1 == n0 + 1, f"status={st_ok} set-cookie={cookie_ok} sessoes {n0}->{n1}")
    st_evil, cookie_evil = replay("http://evil.example"); n2 = sess()
    check("CSRF: o MESMO replay com Origin de outro site NAO autentica (sem cookie, sem sessao)", not cookie_evil and n2 == n1, f"status={st_evil} set-cookie={cookie_evil} sessoes {n1}->{n2}")
    ctx5.close()

    # --- limitacao pela interface ---
    ctx4 = b.new_context(); p4 = ctx4.new_page(); p4.goto(BASE + "/login")
    for i in range(5):
        fill(p4, "E-mail", EMAIL); fill(p4, "Senha", f"errada-numero-{i}-xx"); p4.get_by_role("button", name="Entrar").click(); p4.wait_for_timeout(250)
    fill(p4, "E-mail", EMAIL); fill(p4, "Senha", PW3); p4.get_by_role("button", name="Entrar").click()
    expect(p4.get_by_text("Muitas tentativas")).to_be_visible(); check("apos 5 falhas o login e bloqueado (mesmo com a senha certa)", "/login" in p4.url); ctx4.close()
    # O navegador onde o dono ja entrou (cookie de dispositivo) continua entrando: errar a senha dele de proposito nao o tranca para fora
    page.goto(BASE + "/account/dados"); page.get_by_role("button", name="Sair", exact=True).click(); page.wait_for_url(BASE + "/")
    page.goto(BASE + "/login"); fill(page, "E-mail", EMAIL); fill(page, "Senha", PW3); page.get_by_role("button", name="Entrar").click(); page.wait_for_url("**/account")
    check("navegador conhecido do dono entra mesmo com o e-mail travado por erros de terceiros", True)

    # --- cabecalhos de seguranca ---
    r = page.request.get(BASE + "/"); h = r.headers
    check("CSP presente (sem script de terceiros, sem frames, sem envio de formulario para fora)", "default-src 'self'" in h.get("content-security-policy", "") and "frame-ancestors 'none'" in h.get("content-security-policy", "") and "form-action 'self'" in h.get("content-security-policy", ""), h.get("content-security-policy", ""))
    check("HSTS presente em producao", "max-age=" in h.get("strict-transport-security", ""), str(h.get("strict-transport-security")))
    check("sem X-Powered-By", "x-powered-by" not in h, str(h.get("x-powered-by")))

    # --- ADMIN: painel exige e-mail confirmado + verificacao em duas etapas ---
    psql(f"update users set role='ADMIN' where email='{EMAIL}'")
    page.goto(BASE + "/admin"); page.wait_for_url("**/account/seguranca?admin=1")
    check("ADMIN sem verificacao em duas etapas e mandado para Seguranca (painel nao abre)", "/account/seguranca" in page.url, page.url)
    page.get_by_role("button", name="Ativar verificação em duas etapas").click(); page.wait_for_url("**/account/seguranca?configurar=1")
    secret = page.locator("code").first.inner_text().replace(" ", "")
    check("QR code e chave manual aparecem", page.get_by_alt_text("QR code para o app autenticador").count() == 1 and len(secret) >= 16)
    fill(page, "Código de 6 dígitos que aparece no app", totp(secret)); fill(page, "Sua senha", PW3); page.get_by_role("button", name="Ativar verificação").click()
    expect(page.get_by_text("Guarde estes códigos de recuperação agora")).to_be_visible()
    codes = page.locator("ul.font-mono li").all_inner_texts()
    check("ativacao mostra 10 codigos de recuperacao", len(codes) == 10, str(codes))
    check("segredo guardado cifrado (nao em claro)", secret not in psql(f"select coalesce(\"totpSecretEnc\",'') from users where email='{EMAIL}'"))
    page.goto(BASE + "/admin"); expect(page.get_by_text("Atividade recente no painel")).to_be_visible()
    check("com e-mail confirmado + duas etapas, o painel abre", "/admin" in page.url and "seguranca" not in page.url, page.url)
    check("registro de acoes do painel registra a ativacao", page.get_by_text("Ativou a verificação em duas etapas").count() >= 1)
    # sai e entra de novo: agora o login pede o codigo do app
    page.goto(BASE + "/account/dados"); page.get_by_role("button", name="Sair", exact=True).click(); page.wait_for_url(BASE + "/")
    page.goto(BASE + "/login?next=%2Fadmin"); fill(page, "E-mail", EMAIL); fill(page, "Senha", PW3); page.get_by_role("button", name="Entrar").click()
    page.wait_for_url("**/login/verificacao**")
    check("com duas etapas, a senha certa NAO cria sessao (pede o codigo)", not any("session" in c["name"] and c["value"] for c in ctx.cookies()))
    fill(page, "Código de verificação", "000000" if totp(secret, 1) != "000000" else "111111"); page.get_by_role("button", name="Confirmar").click()
    expect(page.get_by_text("Código incorreto")).to_be_visible(); check("codigo errado e recusado", True)
    fill(page, "Código de verificação", totp(secret, 1)); page.get_by_role("button", name="Confirmar").click(); page.wait_for_url("**/admin")
    ck2 = next((c for c in ctx.cookies() if "session" in c["name"]), None)
    hours = ((ck2["expires"] - time.time()) / 3600) if ck2 else 0
    check("codigo certo entra no painel; sessao de admin expira em ate 12 h", ck2 is not None and 11 <= hours <= 12.1, f"{hours:.1f} h")

    # --- mobile ---
    m = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
    for path in ("/login", "/cadastro", "/esqueci-senha"):
        m.goto(BASE + path); m.wait_for_load_state("load")
        check(f"mobile {path}: sem rolagem horizontal", not m.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth"))
    # --- limpeza ---
    psql(f"delete from users where email like 'e2e-{RUN}%'")
    # So as chaves desta execucao: e-mails dela e os IPs que o servidor enxerga (sem proxy: "unknown"), criadas desde START.
    # AUTH_SECRET precisa ser o mesmo do servidor (tests/run-auth-e2e.sh exporta); se diferir, nada e apagado (falha segura).
    clean_rate_limits(psql, os.environ.get("AUTH_SECRET", "dev-only-insecure-secret"), [EMAIL, f"ninguem-{RUN}@example.test"], ["unknown", "127.0.0.1", "::1"], START)
    check("nenhuma resposta 5xx durante todo o fluxo", not server_errors, str(server_errors[:5]))
    check("console sem erros inesperados", not [e for e in console_errors if "404" not in e and "401" not in e and "500" not in e], str(console_errors[:3]))
    b.close()
print(f"\n{sum(1 for _ in [0])} execucao concluida | falhas: {len(fails)}"); sys.exit(1 if fails else 0)
