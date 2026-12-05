"use client";
import { buttonClasses } from "@/components/ui/Button";

export function RetryButton() {
  return (
    <button type="button" onClick={() => window.location.reload()} className={buttonClasses("primary", "mt-6")}>
      Tentar novamente
    </button>
  );
}
