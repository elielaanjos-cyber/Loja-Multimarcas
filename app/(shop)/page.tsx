import { getBrands, getCategories, getProducts } from "@/lib/catalog";
import { getPricing } from "@/lib/pricing";
import { getHomeBanners, getSiteSettings } from "@/lib/site/content";
import { HeroBanner } from "@/components/home/HeroBanner";
import { BenefitsStrip } from "@/components/home/BenefitsStrip";
import { PromoBanners } from "@/components/home/PromoBanners";
import { Section } from "@/components/home/Section";
import { FeaturedCategories } from "@/components/home/FeaturedCategories";
import { BrandStrip } from "@/components/home/BrandStrip";
import { AboutSection } from "@/components/home/AboutSection";
import { ProductRail } from "@/components/product/ProductRail";

export default async function HomePage() {
  const [products, categories, brands, heroBanners, promoBanners, settings] = await Promise.all([
    getProducts(),
    getCategories(),
    getBrands(),
    getHomeBanners("HERO"),
    getHomeBanners("PROMO"),
    getSiteSettings(),
  ]);

  const bestSellers = products.filter((p) => p.bestSeller).slice(0, 5);
  const deals = products
    .filter((p) => getPricing(p).hasSale)
    .sort((a, b) => getPricing(b).discountPercent - getPricing(a).discountPercent)
    .slice(0, 5);
  const categoryShelves = categories
    .map((category) => ({ category, items: products.filter((p) => p.categorySlug === category.slug).slice(0, 5) }))
    .filter((s) => s.items.length >= 3)
    .slice(0, 3);
  const brandShelves = brands
    .map((brand) => ({ brand, items: products.filter((p) => p.brandSlug === brand.slug).slice(0, 5) }))
    .filter((s) => s.items.length >= 3)
    .slice(0, 2);

  return (
    <>
      <h1 className="sr-only">{settings.tagline || settings.name}</h1>
      <HeroBanner banners={heroBanners} />

      <BenefitsStrip benefits={settings.benefits} />
      <PromoBanners banners={promoBanners} />

      <Section id="categorias" title="Categorias em destaque">
        <FeaturedCategories categories={categories} />
      </Section>

      <Section id="mais-vendidos" title="Produtos mais vendidos" href="/products?best=1">
        <ProductRail products={bestSellers} />
      </Section>

      <Section id="ofertas" title="Ofertas e promoções" href="/products?sale=1">
        <ProductRail products={deals} />
      </Section>

      {categoryShelves.map(({ category, items }) => (
        <Section key={category.slug} id={`categoria-${category.slug}`} title={category.name} href={`/categories/${category.slug}`}>
          <ProductRail products={items} />
        </Section>
      ))}

      <Section id="marcas" title="Compre por marca">
        <BrandStrip brands={brands} />
      </Section>

      {brandShelves.map(({ brand, items }) => (
        <Section key={brand.slug} id={`marca-${brand.slug}`} title={brand.name} href={`/brands/${brand.slug}`} hrefLabel="Ver marca">
          <ProductRail products={items} />
        </Section>
      ))}

      <AboutSection name={settings.name} about={settings.about} />
    </>
  );
}
