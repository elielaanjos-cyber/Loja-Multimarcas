import { cacheLife } from "next/cache";

/** Ano corrente, cacheado: `new Date()` não pode ser lido direto no prerender (Cache Components). */
export async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
