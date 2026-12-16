import type { Metadata } from "next";
import { loadUser } from "@/lib/auth/dal";
import { listMedia } from "@/lib/admin/media";
import { deleteMediaAction } from "@/lib/admin/content-actions";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { CopyLinkButton, MediaUploadButton } from "@/components/admin/MediaTools";
import { AdminUnavailable, Badge, EmptyState, PageHeader } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Imagens" };

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function AdminMediaPage() {
  const user = await loadUser("/admin/imagens", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  let items;
  try {
    items = await listMedia();
  } catch (error) {
    console.error(`[admin] galeria indisponível: ${(error as Error).name}`);
    return <AdminUnavailable />;
  }
  return (
    <>
      <PageHeader
        title="Imagens enviadas"
        description="Todas as fotos enviadas pelo painel. Normalmente você envia as fotos direto no produto ou no banner; aqui dá para ver tudo, copiar o link e apagar o que não usa mais."
        actions={<MediaUploadButton />}
      />
      {items.length === 0 ? (
        <EmptyState title="Nenhuma imagem enviada ainda">As fotos enviadas nos produtos, banners e logotipo aparecem aqui.</EmptyState>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {items.map((m) => (
            <li key={m.id} className="flex flex-col rounded-lg border border-line bg-surface p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura no painel */}
              <img src={m.url} alt={m.name} loading="lazy" className="aspect-square w-full rounded bg-surface-muted object-contain" />
              <p className="mt-2 truncate text-xs font-semibold" title={m.name}>{m.name}</p>
              <p className="text-xs text-ink-muted">{kb(m.size)}{m.width && m.height ? ` · ${m.width}×${m.height}` : ""}</p>
              <div className="mt-1">
                {m.usedBy.length ? <span title={m.usedBy.join("\n")}><Badge tone="ok">Em uso ({m.usedBy.length})</Badge></span> : <Badge>Não usada</Badge>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                <CopyLinkButton path={m.url} />
                {m.usedBy.length === 0 && <ConfirmAction action={deleteMediaAction} fields={{ id: m.id }} label="Apagar" question="Apagar a imagem?" />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
