import { Container } from "@/components/ui/Container";
import type { SiteSettings } from "@/lib/site/settings-schema";

/** Seção "Sobre" da home (editável em Painel > Aparência e textos). Texto vazio = a seção não aparece. */
export function AboutSection({ name, about }: { name: string; about: SiteSettings["about"] }) {
  const paragraphs = about.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length === 0 && about.highlights.length === 0) return null;
  return (
    <section aria-labelledby="sobre" className="mt-16 bg-surface py-12">
      <Container className={`grid gap-6 ${about.highlights.length ? "lg:grid-cols-2" : ""} lg:items-center`}>
        <div>
          <h2 id="sobre" className="text-2xl font-extrabold">{about.title || `Sobre a ${name}`}</h2>
          {paragraphs.map((p, i) => (
            <p key={i} className="mt-3 whitespace-pre-line text-ink-muted">{p}</p>
          ))}
        </div>
        {about.highlights.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {about.highlights.map((h) => (
              <li key={h.title} className="rounded-lg border border-line bg-surface p-4">
                <p className="font-bold">{h.title}</p>
                {h.text && <p className="mt-1 text-sm text-ink-muted">{h.text}</p>}
              </li>
            ))}
          </ul>
        )}
      </Container>
    </section>
  );
}
