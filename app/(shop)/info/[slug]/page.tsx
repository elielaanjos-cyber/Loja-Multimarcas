import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { infoPages } from "@/data/site";
import { Container } from "@/components/ui/Container";
import { SimpleText } from "@/components/ui/SimpleText";
import { getSiteSettings } from "@/lib/site/content";

export function generateStaticParams() {
  return infoPages.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = infoPages.find((p) => p.slug === slug);
  return page ? { title: page.title } : {};
}

async function InfoContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = infoPages.find((p) => p.slug === slug);
  if (!page) notFound();
  const body = (await getSiteSettings()).pages[slug];
  return (
    <Container className="py-12">
      <article className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-extrabold sm:text-3xl">{page.title}</h1>
        <div className="mt-4">
          {body ? (
            <SimpleText text={body} />
          ) : (
            <p className="text-ink-muted">Este conteúdo será publicado em breve.</p>
          )}
        </div>
      </article>
    </Container>
  );
}

/**
 * `params` é lido DENTRO de <Suspense>. Fora dele, o build passa (os parâmetros vêm de generateStaticParams),
 * mas a REGENERAÇÃO em tempo de execução (revalidatePath, expiração do cache) falha com HTTP 500
 * (NEXT_STATIC_GEN_BAILOUT) porque `params` passa a contar como dado de runtime.
 */
export default function InfoPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback=<div className="mx-auto h-96 w-full max-w-7xl animate-pulse rounded-lg bg-surface-muted" aria-busy="true" />>
      <InfoContent params={params} />
    </Suspense>
  );
}
