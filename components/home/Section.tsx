import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/Container";

export function Section({
  id,
  title,
  href,
  hrefLabel = "Ver todos",
  children,
}: {
  id: string;
  title: string;
  href?: string;
  hrefLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <Container>
        <div className="mb-5 flex items-end justify-between gap-4">
          <h2 id={id} className="text-xl font-extrabold sm:text-2xl">
            {title}
          </h2>
          {href && (
            <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
              {hrefLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {children}
      </Container>
    </section>
  );
}
