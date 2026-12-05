import { Container } from "@/components/ui/Container";
import { ButtonLink } from "@/components/ui/Button";
import { ShopChrome } from "@/components/layout/ShopChrome";

export default function NotFound() {
  return (
    <ShopChrome>
    <Container className="py-20 text-center">
      <h1 className="text-3xl font-extrabold">Página não encontrada</h1>
      <p className="mt-2 text-ink-muted">O endereço pode ter mudado ou o produto não está mais no catálogo.</p>
      <ButtonLink href="/" className="mt-6">Voltar para o início</ButtonLink>
    </Container>
    </ShopChrome>
  );
}
