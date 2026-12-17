import type { Metadata } from "next";
import Link from "next/link";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryDashboardStats } from "@/lib/admin/queries";
import { listRecentAdminActions } from "@/lib/admin/audit";
import { AdminUnavailable, Card, PageHeader, StatCard } from "@/components/admin/ui";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Visão geral" };

const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function AdminHomePage() {
  const user = await loadUser("/admin", "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  let stats;
  let activity;
  try {
    [stats, activity] = await Promise.all([queryDashboardStats(), listRecentAdminActions(15)]);
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  return (
    <>
      <PageHeader
        title={`Olá, ${user.name.split(" ")[0]}`}
        description="Resumo real do catálogo, lido do banco de dados agora."
        actions={<Link href="/admin/produtos/novo" className={buttonClasses("primary")}>Novo produto</Link>}
      />

      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-muted">O que você quer fazer?</h3>
      <ul className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ["/admin/produtos/novo", "Cadastrar um produto", "Nome, preço, estoque e fotos."],
          ["/admin/produtos", "Editar ou excluir produtos", "Mudar preço, fotos, descrição, estoque."],
          ["/admin/banners", "Trocar os banners da home", "Imagens grandes de destaque."],
          ["/admin/aparencia", "Nome, logo, cores e contatos", "Faixas de aviso, frete grátis, rodapé."],
          ["/admin/paginas", "Textos das páginas", "Sobre nós, trocas, políticas…"],
          ["/admin/imagens", "Ver todas as imagens enviadas", "Galeria de fotos do site."],
        ].map(([href, title, text]) => (
          <li key={href}>
            <Link href={href} className="block h-full rounded-lg border border-line bg-surface p-4 hover:border-brand hover:bg-accent-soft">
              <span className="block font-bold">{title}</span>
              <span className="text-sm text-ink-muted">{text}</span>
            </Link>
          </li>
        ))}
      </ul>

      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-muted">Catálogo</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Produtos ativos" value={stats.productsActive} hint="Visíveis na loja" />
        <StatCard label="Produtos inativos" value={stats.productsInactive} hint="Fora da loja" />
        <StatCard label="Marcas" value={stats.brands} hint={`${stats.brandsInactive} inativa(s)`} />
        <StatCard label="Categorias" value={stats.categories} hint={`${stats.categoriesInactive} inativa(s)`} />
        <StatCard label="Variantes" value={stats.variants} hint={`${stats.variantsInactive} inativa(s)`} />
      </div>

      <h3 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wide text-ink-muted">Estoque (produtos ativos)</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sem estoque" value={stats.productsOutOfStock} hint="Todas as variantes ativas com 0" tone={stats.productsOutOfStock ? "danger" : undefined} />
        <StatCard label="Estoque baixo" value={stats.productsLowStock} hint={`Alguma variante com 1 a ${stats.lowStockThreshold}`} tone={stats.productsLowStock ? "warn" : undefined} />
        <StatCard label="Estoque não informado" value={stats.productsUnknownStock} hint="Falta informar a quantidade" />
        {stats.productsWithoutActiveVariant > 0 && (
          <StatCard label="Sem variante ativa" value={stats.productsWithoutActiveVariant} hint="Corrija: a página pública falha" tone="danger" />
        )}
      </div>

      <Card className="mt-6" title="Atalhos">
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/estoque?filtro=out" className={buttonClasses("outline")}>Ver itens sem estoque</Link>
          <Link href="/admin/estoque?filtro=low" className={buttonClasses("outline")}>Ver estoque baixo</Link>
          <Link href="/admin/estoque?filtro=unknown" className={buttonClasses("outline")}>Ver estoque não informado</Link>
        </div>
        <p className="mt-4 text-xs text-ink-muted">
          Vendas, pedidos e faturamento não aparecem aqui porque a loja ainda não tem checkout: nenhum desses números existe.
        </p>
      </Card>

      <Card className="mt-6" title="Atividade recente no painel">
        {activity.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhuma alteração registrada ainda.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:justify-between">
                <span>
                  <span className="font-semibold">{a.action}</span>
                  {a.target && <span className="text-ink-muted"> · {a.target}</span>}
                </span>
                <span className="shrink-0 text-xs text-ink-muted">{a.userEmail} · {when.format(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-muted">Quem alterou o quê e quando. Se aparecer algo que você não fez, troque sua senha e confira os administradores.</p>
      </Card>
    </>
  );
}
