"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** true apenas no cliente, após a hidratação. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
