import { Suspense } from "react";
import Link from "next/link";
import { siteConfig } from "@/data/site";
import { getSiteSettings } from "@/lib/site/content";
import { getBrands, getCategories, getGoals, getProducts } from "@/lib/catalog";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { getPricing } from "@/lib/pricing";
import { Container } from "@/components/ui/Container";
import { SearchBox } from "@/components/layout/SearchBox";
import { HeaderActions } from "@/components/layout/HeaderActions";
import { MobileMenu } from "@/components/layout/MobileMenu";
import { DesktopNav } from "@/components/layout/DesktopNav";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { AccountLink } from "@/components/layout/AccountLink";
import { AccountLinkLive } from "@/components/layout/AccountLinkLive";
import { CampaignBar } from "@/components/layout/TopBars";

/** O cabeçalho não pode derrubar a página inteira: sem banco, mostra marca/busca/carrinho sem o menu. */
async function orEmpty<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return []; // já registrado em lib/catalog-queries
    throw error;
  }
}

async function HeaderContent() {
  const [brands, categories, products, goals, settings] = await Promise.all([
    orEmpty(getBrands),
    orEmpty(getCategories),
    orEmpty(getProducts),
    getGoals(),
    getSiteSettings(),
  ]);

  const navCategories = categories.map((c) => ({
    slug: c.slug,
    name: c.name,
    products: products
      .filter((p) => p.categorySlug === c.slug)
      .sort((a, b) => Number(b.bestSeller) - Number(a.bestSeller))
      .slice(0, 6)
      .map((p) => ({ slug: p.slug, name: p.name, brand: p.brand.name })),
  }));
  const suggestions = products.map((p) => ({ slug: p.slug, name: p.name, brand: p.brand.name, price: getPricing(p).current }));

  return (
    <header className="sticky top-0 z-40 bg-surface shadow-md">
        <div className="bg-brand text-brand-foreground">
          <Container className="flex items-center gap-2 py-3 sm:gap-4">
            <MobileMenu categories={categories} brands={brands} goals={goals} />
            <Logo name={settings.name} logoUrl={settings.logoUrl} />
            <SearchBox
              id="busca-desktop"
              className="mx-2 hidden min-w-0 max-w-2xl flex-1 md:block lg:mx-6"
              suggestions={suggestions}
              categories={categories}
              brands={brands}
            />
            <HeaderActions
              account={
                <Suspense fallback={<AccountLink />}>
                  <AccountLinkLive />
                </Suspense>
              }
            />
          </Container>
          <Container className="pb-3 md:hidden">
            <SearchBox id="busca-mobile" suggestions={suggestions} categories={categories} brands={brands} />
          </Container>
        </div>
        <DesktopNav categories={navCategories} brands={brands} goals={goals} />
        <CampaignBar campaign={settings.campaign} />
        <CartDrawer freeShippingThreshold={settings.freeShippingThreshold} />
    </header>
  );
}

function Logo({ name = siteConfig.name, logoUrl = null }: { name?: string; logoUrl?: string | null }) {
  return (
    <Link href="/" className="shrink-0 text-xl font-black italic tracking-[0.08em] sm:text-2xl" aria-label={`${name} - página inicial`}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- logotipo enviado pelo painel (proporção livre)
        <img src={logoUrl} referrerPolicy="no-referrer" alt={name} className="h-9 w-auto max-w-[9rem] object-contain sm:h-11 sm:max-w-[13rem]" />
      ) : (
        name
      )}
    </Link>
  );
}

/** Fallback enxuto (altura próxima à real): só aparece se os dados do catálogo estiverem dinâmicos (ex.: banco fora). */
function HeaderFallback() {
  return (
    <header className="sticky top-0 z-40 bg-brand text-brand-foreground shadow-md">
      <Container className="flex items-center gap-4 py-3">
        <Logo />
        <HeaderActions account={<AccountLink />} />
      </Container>
    </header>
  );
}

/**
 * Os dados do catálogo ficam sob <Suspense>: com o banco fora, o resultado de falha tem vida curta e conta como
 * DINÂMICO; lido fora de um Suspense (no layout raiz) isso gera erros de blocking-prerender e 500 intermitentes.
 * Com o banco no ar o conteúdo é pré-renderizado normalmente (o fallback não aparece).
 */
export function Header() {
  return (
    <Suspense fallback={<HeaderFallback />}>
      <HeaderContent />
    </Suspense>
  );
}
