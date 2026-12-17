import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryAdminBanners, type AdminBanner } from "@/lib/admin/content-queries";
import { deleteBannerAction, moveBannerAction, setBannerActiveAction } from "@/lib/admin/content-actions";
import { one, type SearchParams } from "@/lib/admin/params";
import { bannerGradient } from "@/lib/site/banner-styles";
import { ActionButton } from "@/components/admin/ActionButton";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { ActiveBadge, AdminUnavailable, EmptyState, PageHeader } from "@/components/admin/ui";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Banners" };

function Thumb({ b }: { b: AdminBanner }) {
  const kind = b.placement === "HERO" ? "hero" : "promo";
  return b.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- miniatura no painel
    <img src={b.imageUrl} referrerPolicy="no-referrer" alt="" className="h-20 w-40 shrink-0 rounded border border-line object-cover" />
  ) : (
    <div className={`flex h-20 w-40 shrink-0 items-center justify-center rounded bg-gradient-to-r p-2 text-center text-xs font-black uppercase italic leading-tight text-white ${bannerGradient(b.style, kind)}`}>
      {b.title}
    </div>
  );
}

function BannerList({ title, description, items, placement }: { title: string; description: string; items: AdminBanner[]; placement: "HERO" | "PROMO" }) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-lg font-extrabold">{title}</h3>
          <p className="text-sm text-ink-muted">{description}</p>
        </div>
        <Link href={`/admin/banners/novo?lugar=${placement}`} className={buttonClasses("outline")}>Adicionar aqui</Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Nenhum banner aqui">Esta área não aparece na loja enquanto estiver vazia.</EmptyState>
      ) : (
        <ol className="space-y-3">
          {items.map((b, i) => (
            <li key={b.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3 sm:flex-row sm:items-center">
              <Thumb b={b} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{i + 1}. {b.title || b.eyebrow || "Banner só com imagem"}</p>
                <p className="truncate text-xs text-ink-muted">{b.ctaHref ? `Leva para: ${b.ctaHref}` : "Sem link"}</p>
                <div className="mt-1"><ActiveBadge active={b.isActive} /></div>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                <ActionButton action={moveBannerAction} fields={{ id: b.id, direction: "up" }} className={i === 0 ? "pointer-events-none opacity-40" : ""}>
                  <ArrowUp className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Subir</span>
                </ActionButton>
                <ActionButton action={moveBannerAction} fields={{ id: b.id, direction: "down" }} className={i === items.length - 1 ? "pointer-events-none opacity-40" : ""}>
                  <ArrowDown className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Descer</span>
                </ActionButton>
                <Link href={`/admin/banners/${b.id}`} className={buttonClasses("outline", "px-3 py-1.5")}><Pencil className="mr-1 h-4 w-4" aria-hidden="true" />Editar</Link>
                <ActionButton action={setBannerActiveAction} fields={{ id: b.id, active: b.isActive ? "0" : "1" }}>{b.isActive ? "Esconder" : "Mostrar"}</ActionButton>
                <ConfirmAction action={deleteBannerAction} fields={{ id: b.id }} question="Excluir este banner?" />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default async function AdminBannersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await loadUser("/admin/banners", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  const sp = await searchParams;
  let banners;
  try {
    banners = await queryAdminBanners();
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  return (
    <>
      <PageHeader
        title="Banners da página inicial"
        description="Troque as imagens de destaque da home. As faixas de aviso do topo do site ficam em Aparência e textos."
        actions={<Link href="/admin/banners/novo" className={buttonClasses("primary")}>Novo banner</Link>}
      />
      {one(sp.criado) === "1" && <p role="status" className="mb-4 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium">Banner criado. Ele já aparece na home.</p>}
      {one(sp.excluido) === "1" && <p role="status" className="mb-4 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium">Banner excluído.</p>}
      <BannerList title="Carrossel principal" description="Banners grandes que passam sozinhos no topo da home." placement="HERO" items={banners.filter((b) => b.placement === "HERO")} />
      <BannerList title="Banners menores" description="Aparecem lado a lado, logo abaixo do carrossel (o ideal é ter 2)." placement="PROMO" items={banners.filter((b) => b.placement === "PROMO")} />
    </>
  );
}
