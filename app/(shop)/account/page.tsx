import { CatalogUnavailable } from "@/components/layout/CatalogUnavailable";
import { ButtonLink } from "@/components/ui/Button";
import { loadUser } from "@/lib/auth/dal";
import { logoutAllAction } from "@/lib/auth/actions";

const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" });

export default async function AccountPage() {
  const user = await loadUser("/account");
  if (user === "unavailable") return <CatalogUnavailable />;
  const rows: [string, string][] = [
    ["Nome", user.name],
    ["E-mail", user.email],
    ["Telefone", user.phone ?? "Não informado"],
    ["Cliente desde", fmt.format(user.createdAt)],
  ];
  return (
    <section aria-labelledby="resumo">
      <h2 id="resumo" className="text-lg font-bold">Seus dados</h2>
      <dl className="mt-4 divide-y divide-line rounded-lg border border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:justify-between">
            <dt className="text-sm text-ink-muted">{k}</dt>
            <dd className="text-sm font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap gap-3">
        <ButtonLink href="/account/dados" variant="outline">Editar dados</ButtonLink>
        <ButtonLink href="/account/senha" variant="outline">Alterar senha</ButtonLink>
      </div>
      <form action={logoutAllAction} className="mt-8 border-t border-line pt-5">
        <p className="text-sm text-ink-muted">Perdeu um dispositivo ou usou um computador público? Encerre a sessão em todos os lugares.</p>
        <button type="submit" className="mt-2 text-sm font-semibold text-sale underline">Sair de todos os dispositivos</button>
      </form>
    </section>
  );
}
