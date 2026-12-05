"""Visitante ANTIGO: carrinho/favoritos salvos pela v1 (IDs p01..p26) precisam funcionar com o catalogo do PostgreSQL."""
import re, sys
from playwright.sync_api import sync_playwright
B = "http://localhost:3000"
ok = True
def check(name, cond, detail=""):
    global ok; ok &= bool(cond); print(("PASS " if cond else "FAIL ") + name + ("" if cond else f" -> {detail}"))

# formato exato gravado pela v1 (hooks/useCart.ts): key = productId|flavor|size
cart = [
  {"key":"p06||300 g","productId":"p06","slug":"creatina-monohidratada-growth-supplements","name":"Creatina Monohidratada","brandName":"Growth Supplements","categorySlug":"creatina","size":"300 g","unitPrice":74.9,"originalPrice":89.9,"quantity":2},
  {"key":"p01|Morango|1,8 kg","productId":"p01","slug":"whey-protein-concentrado-growth-supplements","name":"Whey Protein Concentrado","brandName":"Growth Supplements","categorySlug":"proteinas","flavor":"Morango","size":"1,8 kg","unitPrice":219.9,"originalPrice":219.9,"quantity":1},
]
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(locale="pt-BR"); pg = ctx.new_page()
    pg.goto(B + "/"); pg.evaluate("([c,f]) => { localStorage.setItem('loja:cart:v1', JSON.stringify(c)); localStorage.setItem('loja:favorites:v1', JSON.stringify(f)); }", [cart, ["p06", "p20"]])
    pg.goto(B + "/cart"); pg.wait_for_selector("text=Resumo do pedido")
    check("carrinho antigo carrega (2 linhas)", pg.locator('section[aria-label="Itens do carrinho"] > ul > li').count() == 2)
    check("subtotal da v1 preservado (2x74,90 + 219,90 = 369,70)", "369,70" in pg.locator('aside[aria-label="Resumo do pedido"]').inner_text().replace("\xa0", " "))
    pg.get_by_role("link", name="Creatina Monohidratada").click(); pg.wait_for_url("**/products/creatina-monohidratada-growth-supplements")
    h1 = pg.get_by_role("heading", level=1, name=re.compile("Creatina Monohidratada"))
    try: h1.wait_for(state="visible", timeout=8000)
    except Exception: pass
    check("link do item do carrinho abre o produto do banco", h1.count() == 1)
    pg.goto(B + "/favorites"); pg.wait_for_selector("article")
    names = pg.locator("article h3").all_inner_texts()
    check("favoritos antigos (p06, p20) resolvem pelo banco", len(names) == 2, str(names))
    check("favoritos corretos", any("Creatina" in n for n in names) and any("Coqueteleira" in n for n in names), str(names))
    # badge do header reflete o carrinho antigo (3 itens) e favoritos (2)
    pg.goto(B + "/"); pg.wait_for_load_state("networkidle")
    check("badge do carrinho = 3 itens", "3 itens" in pg.get_by_role("link", name="Carrinho").get_attribute("aria-label"))
    check("badge de favoritos = 2", "(2)" in pg.get_by_role("link", name="Favoritos").get_attribute("aria-label"))
    b.close()
sys.exit(0 if ok else 1)
