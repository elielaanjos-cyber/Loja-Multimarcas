import { Suspense } from "react";
import { Container } from "@/components/ui/Container";

/** Telas de autenticação. As páginas leem searchParams/cookies (dinâmico), então ficam sob <Suspense>. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Container className="py-10">
      <div className="mx-auto max-w-md rounded-xl border border-line p-6 shadow-sm sm:p-8">
        <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-surface-muted" aria-busy="true" />}>{children}</Suspense>
      </div>
    </Container>
  );
}
