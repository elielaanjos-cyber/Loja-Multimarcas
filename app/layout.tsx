import type { Metadata } from "next";
import "./globals.css";
import { siteConfig } from "@/data/site";
import { getSiteSettings } from "@/lib/site/content";

/** Nome, frase e descrição vêm do painel (Aparência e textos). `getSiteSettings` tem cache e nunca lança. */
export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  return {
    metadataBase: new URL(siteConfig.url),
    title: { default: s.tagline ? `${s.name} | ${s.tagline}` : s.name, template: `%s | ${s.name}` },
    description: s.description,
    openGraph: { siteName: s.name, locale: "pt_BR", type: "website" },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <a
          href="#conteudo"
          className="sr-only z-50 rounded bg-brand px-4 py-2 text-brand-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
