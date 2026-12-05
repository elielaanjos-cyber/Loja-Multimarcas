import type { Metadata } from "next";
import { getCategories } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { CartView } from "@/components/cart/CartView";

export const metadata: Metadata = { title: "Carrinho", robots: { index: false } };

export default async function CartPage() {
  const categories = await getCategories();
  return (
    <Container className="py-8">
      <h1 className="mb-6 text-2xl font-extrabold sm:text-3xl">Carrinho de compras</h1>
      <CartView categories={categories} />
    </Container>
  );
}
