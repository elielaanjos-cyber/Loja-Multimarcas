-- Regras de integridade que o Prisma não expressa no schema (ignoradas pelo diff do Prisma).
ALTER TABLE "product_variants"
  ADD CONSTRAINT "product_variants_price_nonnegative" CHECK ("price" >= 0),
  ADD CONSTRAINT "product_variants_sale_lt_price" CHECK ("salePrice" IS NULL OR ("salePrice" >= 0 AND "salePrice" < "price")),
  ADD CONSTRAINT "product_variants_stock_nonnegative" CHECK ("stock" IS NULL OR "stock" >= 0);

ALTER TABLE "products"
  ADD CONSTRAINT "products_rating_range" CHECK ("ratingAverage" IS NULL OR ("ratingAverage" >= 0 AND "ratingAverage" <= 5)),
  ADD CONSTRAINT "products_rating_count_nonnegative" CHECK ("ratingCount" IS NULL OR "ratingCount" >= 0);
