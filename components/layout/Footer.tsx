import { Suspense } from "react";
import Link from "next/link";
import { siteConfig, footerGroups } from "@/data/site";
import { getSiteSettings } from "@/lib/site/content";
import { SOCIAL_LABELS, whatsappLink, type SiteSettings } from "@/lib/site/settings-schema";
import { getBrands, getCategories } from "@/lib/catalog";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { Container } from "@/components/ui/Container";
import { CopyrightYear } from "@/components/layout/CopyrightYear";

async function orEmpty<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return [];
    throw error;
  }
}

const head = "text-sm font-extrabold text-ink";
const linkCls = "text-ink-muted hover:text-brand hover:underline";

async function FooterContent() {
  const [categories, brands, settings] = await Promise.all([orEmpty(getCategories), orEmpty(getBrands), getSiteSettings()]);
  const { legal, contact, paymentMethods } = settings;
  const whatsapp = whatsappLink(contact.whatsapp);
  const hasContact = contact.phone || contact.email || contact.hours || whatsapp;
  const social = (Object.keys(SOCIAL_LABELS) as (keyof SiteSettings["social"])[])
    .filter((k) => settings.social[k])
    .map((k) => ({ label: SOCIAL_LABELS[k], href: settings.social[k] as string }));
  const legalLine = [legal.companyName, legal.cnpj, legal.address].filter(Boolean).join(" · ");
  const groupLinks = (indexes: number[]) => indexes.flatMap((i) => footerGroups[i]?.links ?? []);

  return (
    <footer className="border-t-4 border-brand bg-surface text-ink-muted">
      <Container className="grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-1">
          <p className="text-xl font-black italic tracking-[0.08em] text-brand">{settings.name}</p>
          <p className="mt-3 text-sm">{settings.description}</p>
          {hasContact && (
            <ul className="mt-4 space-y-1 text-sm">
              {contact.phone && <li>Telefone: {contact.phone}</li>}
              {whatsapp && (
                <li>
                  WhatsApp:{" "}
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">{contact.whatsapp}</a>
                </li>
              )}
              {contact.email && <li>E-mail: <a href={`mailto:${contact.email}`} className="underline hover:text-brand">{contact.email}</a></li>}
              {contact.hours && <li>Atendimento: {contact.hours}</li>}
            </ul>
          )}
          {social.length > 0 && (
            <>
              <h2 className={`${head} mt-5`}>Redes sociais</h2>
              <ul className="mt-2 flex flex-wrap gap-3 text-sm">
                {social.map((s) => (
                  <li key={s.label}>
                    <a href={s.href} rel="noopener noreferrer" target="_blank" className="underline hover:text-brand">{s.label}</a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {categories.length > 0 && (
          <nav aria-label="Categorias">
            <h2 className={head}>Categorias</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {categories.map((c) => (
                <li key={c.slug}>
                  <Link href={`/categories/${c.slug}`} className={linkCls}>{c.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {brands.length > 0 && (
          <nav aria-label="Marcas">
            <h2 className={head}>Marcas</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {brands.map((b) => (
                <li key={b.slug}>
                  <Link href={`/brands/${b.slug}`} className={linkCls}>{b.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {[
          { title: "Institucional e atendimento", links: groupLinks([0, 1]) },
          { title: "Compras, trocas e devoluções", links: groupLinks([2, 3]) },
        ].map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className={head}>{g.title}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {g.links.map((l) => (
                <li key={l.slug}>
                  <Link href={`/info/${l.slug}`} className={linkCls}>{l.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>

      {paymentMethods.length > 0 && (
        <div className="border-t border-line py-6 text-center">
          <Container>
            <h2 className={head}>Formas de pagamento</h2>
            <ul className="mt-3 flex flex-wrap justify-center gap-2 text-xs">
              {paymentMethods.map((m) => (
                <li key={m} className="rounded border border-line px-2 py-1">{m}</li>
              ))}
            </ul>
          </Container>
        </div>
      )}

      <div className="bg-page py-5">
        <Container className="space-y-1 text-center text-xs text-ink-muted">
          {legalLine && <p>{legalLine}</p>}
          <p>
            As marcas citadas pertencem aos seus respectivos fabricantes. {settings.name} é uma loja independente e não fabrica os produtos comercializados.
          </p>
          <p>© <CopyrightYear /> {settings.name}. Todos os direitos reservados.</p>
        </Container>
      </div>
    </footer>
  );
}

/** Mesmo motivo do Header: dados do catálogo sob <Suspense>. */
export function Footer() {
  return (
    <Suspense fallback={<footer className="border-t-4 border-brand bg-surface py-10 text-center text-xs text-ink-muted">{siteConfig.name}</footer>}>
      <FooterContent />
    </Suspense>
  );
}
