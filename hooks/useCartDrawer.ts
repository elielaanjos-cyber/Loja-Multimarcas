"use client";
import { useSyncExternalStore } from "react";

/** Estado (aberto/fechado) do mini-carrinho. Store mínima em memória, compartilhada entre header e drawer. */
let open = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setCartDrawerOpen(value: boolean) {
  if (open === value) return;
  open = value;
  emit();
}

export function useCartDrawer() {
  const isOpen = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => false,
  );
  return { isOpen, openDrawer: () => setCartDrawerOpen(true), closeDrawer: () => setCartDrawerOpen(false) };
}
