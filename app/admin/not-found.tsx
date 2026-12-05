import { ButtonLink } from "@/components/ui/Button";

export default function AdminNotFound() {
  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
      <h1 className="text-xl font-extrabold">Registro não encontrado</h1>
      <p className="mt-2 text-sm text-ink-muted">Ele pode ter sido alterado ou o endereço está incorreto.</p>
      <ButtonLink href="/admin" className="mt-5">Voltar à visão geral</ButtonLink>
    </div>
  );
}
