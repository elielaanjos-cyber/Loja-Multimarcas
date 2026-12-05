import { Suspense } from "react";
import type { Metadata } from "next";
import { AccountNav } from "@/components/account/AccountNav";
import { Container } from "@/components/ui/Container";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false, follow: false } };

/** Área logada. As páginas filhas leem o cookie de sessão (dinâmico), por isso ficam sob <Suspense>. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <Container className="py-8">
      <h1 className="mb-6 text-2xl font-extrabold sm:text-3xl">Minha conta</h1>
      <div className="grid gap-8 lg:grid-cols-[14rem_1fr]">
        <AccountNav />
        <div className="min-w-0">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-muted" aria-busy="true" />}>{children}</Suspense>
        </div>
      </div>
    </Container>
  );
}
