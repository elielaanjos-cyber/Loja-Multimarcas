import { Suspense } from "react";
import Link from "next/link";
import { siteConfig, footerGroups } from "@/data/site";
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

const head = "text-sm font-bold uppercase tracking-wide text-white";
const linkCls = "text-zinc-300 hover:text-white hover:underline";

async function FooterContent() {
  const [categories, brands] = await Promise.all([orEmpty(getCategories), orEmpty(getBrands)]);
  const { legal, contact, paymentMethods } = siteConfig;
  const hasContact = contact.phone || contact.email || contact.hours;
  const groupLinks = (indexes: number[]) => indexes.flatMap((i) => footerGroups[i]?.links ?? []);

  return (
    <footer className="mt-16 bg-brand text-zinc-300">
      <Container className="grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-1">
          <p className="text-xl font-black tracking-[0.12em] text-white">{siteConfig.name}</p>
          <p className="mt-3 text-sm">{siteConfig.description}</p>
          {hasContact && (
            <ul className="mt-4 space-y-1 text-sm">
              {contact.phone && <li>Telefone: {contact.phone}</li>}
              {contact.email && <li>E-mail: {contact.email}</li>}
              {contact.hours && <li>Atendimento: {contact.hours}</li>}
            </ul>
          )}
          <h2 className={`${head} mt-5`}>Redes sociais</h2>
          <ul className="mt-2 flex flex-wrap gap-3 text-sm">
            {siteConfig.social.map((s) => (
              <li key={s.label}>
                {s.href ? (
                  <a href={s.href} rel="noopener noreferrer" target="_blank" className="underline hover:text-white">
                    {s.label}
                  </a>
                ) : (
                  <span className="text-zinc-500" title="Link a configurar">
                    {s.label}
                  </span>
                )}
              </li>
            ))}
          </ul>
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
        <div className="border-t border-white/10 py-4">
          <Container>
            <h2 className={head}>Formas de pagamento</h2>
            <ul className="mt-2 flex flex-wrap gap-2 text-xs">
              {paymentMethods.map((m) => (
                <li key={m} className="rounded border border-white/20 px-2 py-1">{m}</li>
              ))}
            </ul>
          </Container>
        </div>
      )}

      <div className="border-t border-white/10 py-5">
        <Container className="space-y-1 text-xs text-zinc-400">
          <p>{legal.companyName} · {legal.cnpj} · {legal.address}</p>
          <p>
            As marcas citadas pertencem aos seus respectivos fabricantes. {siteConfig.name} é uma loja independente e não fabrica os produtos comercializados.
          </p>
          <p>© <CopyrightYear /> {siteConfig.name}. Todos os direitos reservados.</p>
        </Container>
      </div>
    </footer>
  );
}

/** Mesmo motivo do Header: dados do catálogo sob <Suspense>. */
export function Footer() {
  return (
    <Suspense fallback={<footer className="mt-16 bg-brand py-10 text-center text-xs text-zinc-400">{siteConfig.name}</footer>}>
      <FooterContent />
    </Suspense>
  );
}
