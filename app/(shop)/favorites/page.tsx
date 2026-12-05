import type { Metadata } from "next";
import { getProducts } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { FavoritesView } from "@/components/catalog/FavoritesView";

export const metadata: Metadata = { title: "Favoritos", robots: { index: false } };

export default async function FavoritesPage() {
  const products = await getProducts();
  return (
    <Container className="py-8">
      <h1 className="mb-6 text-2xl font-extrabold sm:text-3xl">Favoritos</h1>
      <FavoritesView products={products} />
    </Container>
  );
}
