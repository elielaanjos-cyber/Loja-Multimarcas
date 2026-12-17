export interface CartLine {
  key: string;
  productId: string;
  slug: string;
  name: string;
  brandName: string;
  categorySlug: string;
  flavor?: string;
  size?: string;
  /**
   * Preços SÓ PARA EXIBIÇÃO (copiados para o localStorage quando o item entrou no carrinho; o cliente pode alterá-los).
   * Um checkout NUNCA pode usar estes valores: recalcule no servidor pelo banco (ver AGENTS.md, "Regras de segurança").
   */
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  maxQuantity?: number;
}
