import { LOW_STOCK_THRESHOLD } from "@/lib/admin/constants";

/**
 * Estoque de UMA variante. `null` = não informado (NÃO é zero e nunca deve ser tratado como disponível).
 *  unknown: null · out: 0 · low: 1..LOW_STOCK_THRESHOLD · ok: acima disso.
 */
export type StockStatus = "unknown" | "out" | "low" | "ok";

export function stockStatus(stock: number | null, threshold = LOW_STOCK_THRESHOLD): StockStatus {
  if (stock === null) return "unknown";
  if (stock <= 0) return "out";
  return stock <= threshold ? "low" : "ok";
}

export const stockStatusLabel: Record<StockStatus, string> = {
  unknown: "Não informado",
  out: "Sem estoque",
  low: "Estoque baixo",
  ok: "Em estoque",
};

/**
 * Situação de um PRODUTO, a partir do estoque das suas variantes ATIVAS:
 *  none: sem variante ativa · out: todas com 0 · low: alguma com estoque baixo (e o produto não está esgotado)
 *  unknown: alguma sem estoque informado · ok: todas acima do limite.
 */
export type ProductStockStatus = StockStatus | "none";

export function productStockStatus(activeStocks: (number | null)[], threshold = LOW_STOCK_THRESHOLD): ProductStockStatus {
  if (activeStocks.length === 0) return "none";
  const statuses = activeStocks.map((s) => stockStatus(s, threshold));
  if (statuses.every((s) => s === "out")) return "out";
  if (statuses.includes("low")) return "low";
  if (statuses.includes("unknown")) return "unknown";
  return "ok";
}
