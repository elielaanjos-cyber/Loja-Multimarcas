-- CreateEnum
CREATE TYPE "BannerPlacement" AS ENUM ('HERO', 'PROMO');

-- CreateTable
CREATE TABLE "banners" (
    "id" TEXT NOT NULL,
    "placement" "BannerPlacement" NOT NULL DEFAULT 'HERO',
    "eyebrow" TEXT,
    "title" TEXT,
    "subtitle" TEXT,
    "ctaLabel" TEXT,
    "ctaHref" TEXT,
    "imageUrl" TEXT,
    "mobileImageUrl" TEXT,
    "style" TEXT NOT NULL DEFAULT 'azul',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "media_files" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sha256" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "banners_placement_isActive_sortOrder_idx" ON "banners"("placement", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "media_files_sha256_key" ON "media_files"("sha256");

-- CreateIndex
CREATE INDEX "media_files_createdAt_idx" ON "media_files"("createdAt");

-- Banners iniciais: os mesmos que estavam fixos no código (data/banners.ts), para a home continuar igual após a migração.
-- Podem ser editados ou apagados pelo painel (/admin/banners).
INSERT INTO "banners" ("id", "placement", "eyebrow", "title", "subtitle", "ctaLabel", "ctaHref", "style", "sortOrder", "updatedAt") VALUES
  ('banner_inicial_proteinas', 'HERO', 'Multimarcas', 'Proteínas das principais marcas', 'Compare opções de diferentes fabricantes em um só lugar.', 'Ver proteínas', '/categories/proteinas', 'azul', 1, CURRENT_TIMESTAMP),
  ('banner_inicial_ofertas', 'HERO', 'Ofertas', 'Produtos em promoção', 'Veja os itens com preço promocional no catálogo.', 'Ver ofertas', '/products?sale=1', 'laranja', 2, CURRENT_TIMESTAMP),
  ('banner_inicial_marcas', 'HERO', 'Marcas', 'Compre pela sua marca preferida', 'Growth, Max Titanium, Integralmedica, DUX, Dark Lab, Probiótica e outras.', 'Explorar catálogo', '/products', 'verde', 3, CURRENT_TIMESTAMP),
  ('banner_inicial_promo_ofertas', 'PROMO', 'Ofertas', 'Produtos em promoção', 'Veja os itens com preço promocional.', 'Ver ofertas', '/products?sale=1', 'vermelho', 1, CURRENT_TIMESTAMP),
  ('banner_inicial_promo_mais_vendidos', 'PROMO', 'Destaques', 'Mais vendidos', 'Os produtos que mais saem da loja.', 'Ver mais vendidos', '/products?best=1', 'marinho', 2, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
