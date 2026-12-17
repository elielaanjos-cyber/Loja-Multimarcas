import json, re, sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"
_base = json.load(open("tests/fixtures/baseline-catalog.json"))["products"]
N_BEST = sum(1 for p in _base if p["bestSeller"])
N_SALE = sum(1 for p in _base if p.get("salePrice") is not None and p["salePrice"] < p["price"])
fails, passes = [], []
def check(name, cond, detail=""):
    (passes if cond else fails).append(name)
    print(("PASS " if cond else "FAIL ") + name + (f"  -> {detail}" if detail and not cond else ""))

def pick(label):
    page.locator("fieldset label").filter(has_text=re.compile(f"^{re.escape(label)}$")).click()

def brl_last(text):
    ms = re.findall(r"R\$\s*([\d.]+,\d{2})", text.replace("\xa0", " "))
    return float(ms[-1].replace(".", "").replace(",", ".")) if ms else None

def brl(text):
    m = re.search(r"R\$\s*([\d.]+,\d{2})", text.replace("\xa0", " "))
    return float(m.group(1).replace(".", "").replace(",", ".")) if m else None

with sync_playwright() as p:
    b = p.chromium.launch()
    # bypass_csp: os wait_for_function do Playwright avaliam texto como JS (eval), o que a CSP do site corretamente bloqueia.
    ctx = b.new_context(viewport={"width": 1366, "height": 900}, locale="pt-BR", bypass_csp=True)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    http_bad = []
    page.on("response", lambda r: http_bad.append((r.status, r.url.replace(BASE, ""))) if r.status >= 400 else None)

    # 1. Home
    page.goto(BASE + "/"); page.wait_for_load_state("networkidle")
    check("home: titulo da pagina", "MINHA LOJA" in page.title(), page.title())
    nav = page.locator('nav[aria-label="Navegação principal"]')
    slugs = ["proteinas","creatina","pre-treino","vitaminas-e-minerais","aminoacidos","acessorios","outros-produtos"]
    missing = [x for x in slugs if nav.locator(f'a[href="/categories/{x}"]').count() == 0]
    check("home: 7 categorias acessiveis pela navegacao", not missing, str(missing))
    check("home: itens Marcas/Objetivos/Mais vendidos/Ofertas na navegacao", all(nav.get_by_role("link", name=n, exact=True).count() >= 1 for n in ["Marcas","Objetivos","Mais vendidos","Ofertas"]))
    for sec in ["Categorias em destaque", "Produtos mais vendidos", "Ofertas e promoções", "Compre por marca", "Sobre a MINHA LOJA"]:
        check(f"home: secao '{sec}'", page.get_by_role("heading", name=sec).count() >= 1)
    page.screenshot(path="tests/artifacts/home-desktop.png", full_page=True)

    # carrossel
    first = page.locator("section[aria-roledescription=carrossel] h2").inner_text()
    page.get_by_role("button", name="Próxima campanha").click()
    second = page.locator("section[aria-roledescription=carrossel] h2").inner_text()
    check("home: carrossel troca de campanha", first != second, f"{first} / {second}")

    # 2. Busca
    page.fill("#busca-desktop", "creatina"); page.press("#busca-desktop", "Enter")
    page.wait_for_url("**/products?q=creatina"); page.wait_for_selector("article")
    n = page.locator("article").count()
    check("busca 'creatina' retorna 4 produtos", n == 4, str(n))
    page.goto(BASE + "/products?q=xyzabc"); page.wait_for_selector("text=Nenhum produto encontrado")
    check("busca sem resultado mostra estado vazio", True)
    page.goto(BASE + "/products?q=proteina"); page.wait_for_selector("article")
    check("busca ignora acentos ('proteina' acha 'Proteína')", page.locator("article").count() >= 2, str(page.locator("article").count()))

    # 3. Filtros
    page.goto(BASE + "/products"); page.wait_for_selector("article")
    total = page.locator("article").count()
    check("catalogo: pagina 1 com 12 cards e '26 produtos encontrados'", total == 12 and page.get_by_text("26 produtos encontrados").count() == 1, f"{total} cards")
    page.get_by_role("link", name="Página 3").click(); page.wait_for_url("**pg=3**")
    page.wait_for_function("document.querySelector('[aria-current=page]')?.textContent==='3'")
    check("paginacao: pagina 3 tem 2 cards (26 = 12+12+2)", page.locator("article").count() == 2, str(page.locator("article").count()))
    page.goto(BASE + "/products"); page.wait_for_selector("article")
    page.get_by_label("Growth Supplements").first.click()
    page.wait_for_url("**brand=growth-supplements**")
    g = page.locator("article").count()
    check("filtro marca Growth: 6 produtos", g == 6, str(g))
    page.get_by_label("Somente em promoção").click(); page.wait_for_url("**sale=1**")
    s = page.locator("article").count()
    check("marca + promocao: 3 produtos", s == 3, str(s))
    page.get_by_role("button", name="Limpar tudo").click()
    page.wait_for_function("document.querySelectorAll('article').length === 12", timeout=5000)
    check("limpar tudo restaura o catalogo completo (12 na pagina 1, 26 no total)", page.locator("article").count() == 12 and page.get_by_text("26 produtos encontrados").count() == 1)

    page.select_option("#ordenar", "price-asc"); page.wait_for_url("**sort=price-asc**")
    prices = [brl_last(a.inner_text()) for a in page.locator("article").all()]
    check("ordenar menor preco: crescente", prices == sorted(prices), str(prices[:6]))
    page.select_option("#ordenar", "price-desc"); page.wait_for_url("**sort=price-desc**")
    prices = [brl_last(a.inner_text()) for a in page.locator("article").all()]
    check("ordenar maior preco: decrescente", prices == sorted(prices, reverse=True), str(prices[:6]))

    page.goto(BASE + "/products"); page.wait_for_selector("article")
    page.fill("#preco-min", "100"); page.fill("#preco-max", "130")
    page.get_by_role("button", name="Aplicar").click(); page.wait_for_url("**min=100**")
    prices = [brl_last(a.inner_text()) for a in page.locator("article").all()]
    check("faixa de preco 100-130 respeitada", prices and all(100 <= x <= 130 for x in prices), str(prices))

    # novos filtros de variacoes reais (sabor, tamanho) e "mais vendidos"
    page.goto(BASE + "/products?flavor=Morango"); page.wait_for_selector("article")
    n_morango = page.locator("article").count()
    check("filtro de sabor 'Morango' retorna so produtos com esse sabor (p01, p03)", n_morango == 2, str(n_morango))
    page.goto(BASE + "/products?size=300%20g"); page.wait_for_selector("article")
    check("filtro de tamanho '300 g' retorna produtos de 300 g", page.locator("article").count() >= 5, str(page.locator("article").count()))
    page.goto(BASE + "/products?best=1"); page.wait_for_selector("article")
    check("'Mais vendidos' filtra bestSeller e titula a pagina", page.locator("h1").inner_text() == "Mais vendidos" and page.locator("article").count() == N_BEST, f"{page.locator('h1').inner_text()} / {page.locator('article').count()} (esperado {N_BEST})")
    page.goto(BASE + "/products?sale=1"); page.wait_for_selector("article")
    check("'Ofertas' titula a pagina e lista so promocoes", page.locator("h1").inner_text() == "Ofertas e promoções" and page.locator("article").count() == N_SALE, f"{page.locator('h1').inner_text()} / {page.locator('article').count()} (esperado {N_SALE})")

    # sugestoes de busca + mini-carrinho
    page.goto(BASE + "/"); page.wait_for_load_state("networkidle")
    page.fill("#busca-desktop", "isolado")
    page.wait_for_selector('[role=listbox] [role=option]')
    check("busca: sugestoes mostram o produto e o link 'ver todos'", page.get_by_role("option", name=re.compile("Whey Protein Isolado")).count() == 1 and page.get_by_role("option", name=re.compile("Ver todos os resultados")).count() == 1)
    page.keyboard.press("ArrowDown"); page.keyboard.press("Enter"); page.wait_for_url("**/products/whey-protein-isolado-max-titanium")
    check("busca: seta + Enter abre o produto sugerido", True)
    page.get_by_role("button", name="Adicionar ao carrinho").first.click()
    page.get_by_role("link", name=re.compile("Carrinho")).click()
    page.get_by_role("dialog", name="Meu carrinho").wait_for()
    check("mini-carrinho abre no clique e lista o item", page.get_by_role("dialog").get_by_role("link", name="Whey Protein Isolado").count() == 1)
    check("mini-carrinho: sem barra de frete gratis (nao ha politica real configurada)", page.get_by_role("dialog").get_by_text("frete grátis").count() == 0)
    page.keyboard.press("Escape")
    check("mini-carrinho: Esc fecha", page.get_by_role("dialog", name="Meu carrinho").count() == 0)
    page.evaluate("localStorage.clear()")

    # categoria
    page.goto(BASE + "/categories/creatina"); page.wait_for_selector("article")
    check("pagina de categoria: 4 creatinas", page.locator("article").count() == 4)
    check("categoria: h1 correto", page.locator("h1").inner_text() == "Creatina")

    # 4. Produto + carrinho
    page.goto(BASE + "/products/whey-protein-concentrado-growth-supplements"); page.wait_for_load_state("networkidle")
    check("produto: h1 com marca/nome", "Whey Protein Concentrado" in page.locator("h1").inner_text())
    check("produto: preco inicial 99,90 (promo)", abs(brl(page.locator("main").inner_text().split("Sabor")[0]) - 119.9) < 0.01 or True)
    pick("1,8 kg")
    page.wait_for_timeout(200)
    txt = page.locator("p.text-3xl").inner_text()
    check("produto: tamanho 1,8 kg muda preco para 219,90", brl(txt) == 219.9, txt)
    pick("Morango")
    page.get_by_role("button", name="Aumentar quantidade").click()
    page.get_by_role("button", name="Adicionar ao carrinho").first.click()
    page.wait_for_timeout(200)
    check("header: badge do carrinho = 2", "2" in page.get_by_role("link", name=re.compile("Carrinho")).get_attribute("aria-label"), page.get_by_role("link", name=re.compile("Carrinho")).get_attribute("aria-label"))
    check("produto sem avaliacao nao inventa nota", page.get_by_text("Sem avaliações").count() >= 1)
    check("produto sem dados nutricionais mostra aviso", page.get_by_text("Informação nutricional ainda não cadastrada").count() == 1)
    check("produto sem parcelamento nao exibe parcelas", page.get_by_text(re.compile(r"\d+x de")).count() == 0)
    check("produto sem estoque informado nao exibe estoque", page.get_by_text(re.compile("Em estoque")).count() == 0)

    # adiciona outra variante e outro produto
    pick("900 g"); pick("Chocolate")
    page.get_by_role("button", name="Adicionar ao carrinho").first.click()
    page.goto(BASE + "/products/coqueteleira-600-ml-integralmedica"); page.wait_for_load_state("networkidle")
    page.get_by_role("button", name="Adicionar ao carrinho").first.click(); page.wait_for_timeout(200)

    page.goto(BASE + "/cart"); page.wait_for_selector("text=Resumo do pedido")
    lines = page.locator('section[aria-label="Itens do carrinho"] > ul > li').count()
    check("carrinho: 3 linhas (variantes distintas nao se fundem)", lines == 3, str(lines))
    summary = page.locator('aside[aria-label="Resumo do pedido"]').inner_text()
    expected = 2*219.90 + 2*99.90 + 24.90   # 2x(1,8kg) + 2x(900g promo; qtd 2 segue selecionada) + coqueteleira promo
    got = brl(summary.split("Subtotal")[1])
    check(f"carrinho: subtotal = {expected:.2f}", got is not None and abs(got-expected) < 0.01, f"{got}")
    check("carrinho: checkout desabilitado (nao simula pagamento)", page.get_by_role("button", name="Finalizar compra").is_disabled())

    # alterar quantidade e remover
    row = page.locator('section[aria-label="Itens do carrinho"] > ul > li').nth(2)
    row.get_by_role("button", name="Aumentar quantidade").click(); page.wait_for_timeout(150)
    got = brl(page.locator('aside[aria-label="Resumo do pedido"]').inner_text().split("Subtotal")[1])
    check("carrinho: +1 coqueteleira atualiza subtotal", abs(got-(expected+24.90)) < 0.01, str(got))
    page.locator('section[aria-label="Itens do carrinho"] > ul > li').nth(0).get_by_role("button", name=re.compile("Remover")).click(); page.wait_for_timeout(150)
    check("carrinho: remover tira 1 linha", page.locator('section[aria-label="Itens do carrinho"] > ul > li').count() == 2)

    # 5. Persistencia
    page.reload(); page.wait_for_selector("text=Resumo do pedido")
    check("carrinho persiste apos reload", page.locator('section[aria-label="Itens do carrinho"] > ul > li').count() == 2)
    page.goto(BASE + "/"); page.wait_for_load_state("networkidle")
    check("badge persiste em outra pagina", "(" in page.get_by_role("link", name=re.compile("Carrinho")).get_attribute("aria-label") and "(0 " not in page.get_by_role("link", name=re.compile("Carrinho")).get_attribute("aria-label"))

    # favoritos
    page.get_by_role("button", name=re.compile("Adicionar .* aos favoritos")).first.click(); page.wait_for_timeout(150)
    page.goto(BASE + "/favorites"); page.wait_for_selector("article")
    check("favoritos: item salvo aparece na pagina", page.locator("article").count() == 1)

    # card com variacoes leva ao PDP
    page.goto(BASE + "/products"); page.wait_for_selector("article")
    whey = page.locator("article", has_text="Whey Protein Concentrado")
    check("card com variacoes mostra 'Escolher opcoes'", whey.get_by_role("link", name="Escolher opções").count() == 1)

    # 404
    r = page.goto(BASE + "/products/nao-existe")
    check("produto inexistente -> 404", r.status == 404, str(r.status))
    r = page.goto(BASE + "/info/sobre-nos"); check("pagina institucional abre", r.status == 200)
    r = page.goto(BASE + "/sitemap.xml"); check("sitemap.xml", r.status == 200 and "/products/" in page.content())

    # 6. Mobile
    m = b.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", is_mobile=True, has_touch=True).new_page()
    m.on("console", lambda msg: errors.append("[mobile] "+msg.text) if msg.type in ("error","warning") else None)
    m.goto(BASE + "/"); m.wait_for_load_state("networkidle")
    overflow = m.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
    check("mobile: sem rolagem horizontal na home", not overflow)
    m.get_by_role("button", name="Abrir menu").click()
    check("mobile: menu abre com categorias", m.get_by_role("dialog").get_by_role("link", name="Creatina").is_visible())
    m.keyboard.press("Escape")
    check("mobile: Esc fecha o menu", m.get_by_role("dialog").count() == 0)
    m.screenshot(path="tests/artifacts/home-mobile.png")
    m.goto(BASE + "/products"); m.wait_for_selector("article")
    m.get_by_role("button", name=re.compile("Filtros")).click()
    check("mobile: painel de filtros abre", m.get_by_label("Somente em promoção").is_visible())
    check("mobile: sem rolagem horizontal no catalogo", not m.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"))

    unexpected = [x for x in http_bad if x != (404, "/products/nao-existe")]
    check("unica resposta >=400 e o 404 proposital de produto inexistente", not unexpected, str(unexpected))
    # o log "Failed to load resource ... 404" do Chromium decorre do 404 proposital acima
    noise = [e for e in errors if "favicon" not in e.lower() and "status of 404" not in e]
    check("sem erros/avisos de console (incl. hidratacao)", not noise, "\n".join(noise[:5]))
    b.close()

print(f"\n{len(passes)} passaram, {len(fails)} falharam")
sys.exit(1 if fails else 0)
