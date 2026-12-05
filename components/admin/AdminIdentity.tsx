/** Quem está logado (dados vêm da guarda do layout; este componente não lê sessão nem banco). */
export function AdminIdentity({ name, email }: { name: string; email: string }) {
  return (
    <div className="hidden min-w-0 text-right sm:block" title={email}>
      <p className="truncate text-sm font-semibold leading-tight">{name}</p>
      <p className="text-xs leading-tight text-ink-muted">Administrador</p>
    </div>
  );
}
