import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { goals } from "@/data/categories";
import { loadUser } from "@/lib/auth/dal";
import { CatalogUnavailableError } from "@/lib/catalog-errors";
import { queryAdminProduct, queryBrandOptions, queryCategoryOptions } from "@/lib/admin/queries";
import { stockStatus, stockStatusLabel } from "@/lib/admin/stock";
import { one, type SearchParams } from "@/lib/admin/params";
import { setProductActiveAction } from "@/lib/admin/actions";
import { ActionButton } from "@/components/admin/ActionButton";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { deleteProductAction, deleteVariantAction } from "@/lib/admin/content-actions";
import { ProductForm } from "@/components/admin/ProductForm";
import { VariantForm } from "@/components/admin/VariantForm";
import { ActiveBadge, AdminUnavailable, Badge, Card, formatMoney, PageHeader } from "@/components/admin/ui";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Editar produto" };

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const { id } = await params;
  const user = await loadUser(`/admin/produtos/${encodeURIComponent(id)}`, "ADMIN");
  if (user === "unavailable") return <AdminUnavailable />;
  const created = one((await searchParams).criado) === "1";
  let product, brands, categories;
  try {
    [product, brands, categories] = await Promise.all([queryAdminProduct(id), queryBrandOptions(), queryCategoryOptions()]);
  } catch (error) {
    if (error instanceof CatalogUnavailableError) return <AdminUnavailable />;
    throw error;
  }
  if (!product) notFound();

  const activeVariants = product.variants.filter((v) => v.isActive);
  const visible = product.isActive && product.brandActive && product.categoryActive && activeVariants.length > 0;

  return (
    <>
      <PageHeader
        title={product.name}
        description={`/${product.slug}`}
        actions={
          <>
            <Link href="/admin/produtos" className={buttonClasses("outline")}>Voltar à lista</Link>
            {visible && <Link href={`/products/${product.slug}`} className={buttonClasses("outline")}>Ver na loja</Link>}
            <ActionButton action={setProductActiveAction} fields={{ id: product.id, active: product.isActive ? "0" : "1" }} variant={product.isActive ? "outline" : "primary"}>
              {product.isActive ? "Desativar produto" : "Ativar produto"}
            </ActionButton>
            <ConfirmAction action={deleteProductAction} fields={{ id: product.id }} label="Excluir produto" question="Excluir o produto e todas as variantes? Não dá para desfazer (para só esconder, use Desativar)." />
          </>
        }
      />

      {created && <p role="status" className="mb-4 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium">Produto cadastrado. Ele já está no catálogo; adicione abaixo os demais tamanhos e sabores.</p>}
      {product.isActive && !product.brandActive && <p role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">A marca deste produto está inativa: ele não aparece na loja.</p>}
      {product.isActive && !product.categoryActive && <p role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">A categoria deste produto está inativa: ele não aparece na loja.</p>}
      {product.isActive && activeVariants.length === 0 && <p role="alert" className="mb-4 rounded-md border border-sale bg-accent-soft px-3 py-2 text-sm text-sale">Produto ativo sem variante ativa: a página pública dele falha. Ative ou cadastre uma variante.</p>}

      <ProductForm mode="edit" brands={brands} categories={categories} goals={goals} product={product} />

      <h2 className="mb-1 mt-8 text-lg font-extrabold">Variantes</h2>
      <p className="mb-3 max-w-2xl text-sm text-ink-muted">
        Tamanhos e sabores. O preço é único por tamanho (como o catálogo exibe): ao salvar uma variante, as demais do mesmo tamanho recebem o mesmo preço.
        A variante padrão define o preço de vitrine; para trocá-la, marque outra como padrão.
      </p>
      <div className="space-y-3">
        {product.variants.map((v) => (
          <details key={v.id} className="rounded-lg border border-line bg-surface">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <span className="font-semibold">{[v.size, v.flavor].filter(Boolean).join(" · ") || "Variante única"}</span>
              <span className="text-xs text-ink-muted">{v.sku}</span>
              <span className="text-sm tabular-nums">{v.salePrice !== null ? `${formatMoney(v.salePrice)} (de ${formatMoney(v.price)})` : formatMoney(v.price)}</span>
              <Badge tone={v.stock === null ? "muted" : v.stock === 0 ? "danger" : stockStatus(v.stock) === "low" ? "warn" : "ok"}>{v.stock === null ? stockStatusLabel.unknown : `${v.stock} un.`}</Badge>
              {v.isDefault && <Badge tone="info">Padrão</Badge>}
              <ActiveBadge active={v.isActive} />
            </summary>
            <div className="space-y-3 border-t border-line p-4">
              <VariantForm productId={product.id} variant={v} />
              {product.variants.length > 1 && <ConfirmAction action={deleteVariantAction} fields={{ id: v.id }} label="Excluir variante" question="Excluir esta variante?" />}
            </div>
          </details>
        ))}
        {product.variants.length === 0 && <p className="text-sm text-ink-muted">Nenhuma variante cadastrada.</p>}
      </div>

      <Card className="mt-4" title="Adicionar variante" description="Informe o novo tamanho e/ou sabor.">
        <VariantForm productId={product.id} />
      </Card>
    </>
  );
}
