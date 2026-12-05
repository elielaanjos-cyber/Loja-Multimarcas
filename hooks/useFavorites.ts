"use client";
import { useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";

const EMPTY: string[] = [];
const store = createLocalStore<string[]>("loja:favorites:v1", EMPTY);

function toggle(productId: string) {
  const ids = store.getSnapshot();
  store.set(ids.includes(productId) ? ids.filter((i) => i !== productId) : [...ids, productId]);
}

export function useFavorites() {
  const ids = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return { ids, count: ids.length, isFavorite: (id: string) => ids.includes(id), toggle };
}
