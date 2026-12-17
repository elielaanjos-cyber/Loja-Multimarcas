/**
 * Mostra um texto digitado no painel com formatação simples, sem HTML (nada é interpretado como código):
 * linha em branco separa parágrafos; "# " = subtítulo; "- " = item de lista.
 */
export function SimpleText({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4 text-ink-muted">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => /^[-*•]\s+/.test(l.trim()))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{l.trim().replace(/^[-*•]\s+/, "")}</li>)}
            </ul>
          );
        }
        if (lines.length === 1 && /^#{1,3}\s+/.test(block)) {
          return <h2 key={i} className="pt-2 text-lg font-bold text-ink">{block.replace(/^#{1,3}\s+/, "")}</h2>;
        }
        return <p key={i} className="whitespace-pre-line">{block}</p>;
      })}
    </div>
  );
}
