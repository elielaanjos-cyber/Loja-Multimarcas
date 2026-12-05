"use client";
import { useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";
import type { CartLine } from "@/types/cart";

const EMPTY: CartLine[] = [];
const store = createLocalStore<CartLine[]>("loja:cart:v1", EMPTY);
const MAX_PER_LINE = 99;

export type NewCartItem = Omit<CartLine, "key" | "quantity"> & { quantity?: number };

export function makeLineKey(productId: string, flavor?: string, size?: string) {
  return [productId, flavor ?? "", size ?? ""].join("|");
}

function limit(line: Pick<CartLine, "maxQuantity">, quantity: number) {
  return Math.max(1, Math.min(quantity, line.maxQuantity ?? MAX_PER_LINE, MAX_PER_LINE));
}

function addItem(item: NewCartItem) {
  const lines = store.getSnapshot();
  const key = makeLineKey(item.productId, item.flavor, item.size);
  const quantity = item.quantity ?? 1;
  const existing = lines.find((l) => l.key === key);
  if (existing) {
    store.set(
      lines.map((l) => (l.key === key ? { ...l, quantity: limit(l, l.quantity + quantity) } : l)),
    );
  } else {
    store.set([...lines, { ...item, key, quantity: limit(item, quantity) }]);
  }
}

function setQuantity(key: string, quantity: number) {
  store.set(
    store.getSnapshot().map((l) => (l.key === key ? { ...l, quantity: limit(l, quantity) } : l)),
  );
}

function removeItem(key: string) {
  store.set(store.getSnapshot().filter((l) => l.key !== key));
}

function clear() {
  store.set([]);
}

export function useCart() {
  const lines = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  return { lines, count, subtotal, addItem, setQuantity, removeItem, clear };
}
