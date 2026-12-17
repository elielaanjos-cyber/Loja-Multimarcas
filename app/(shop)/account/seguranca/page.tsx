import QRCode from "qrcode";
import { ResendVerificationForm } from "@/components/auth/AuthForms";
import { ConfirmTotpForm, DisableTotpForm } from "@/components/auth/SecurityForms";
import { CatalogUnavailable } from "@/components/layout/CatalogUnavailable";
import { startTotpSetupAction } from "@/lib/auth/actions";
import { loadUser } from "@/lib/auth/dal";
import { pendingTotpSecret, recoveryCodesLeft } from "@/lib/auth/service";
import { otpauthUri } from "@/lib/auth/totp";
import { getSiteSettings } from "@/lib/site/content";
import { buttonClasses } from "@/components/ui/Button";

type Search = { admin?: string; configurar?: string; verificado?: string; desativado?: string; recuperacao?: string };

const box = "rounded-lg border border-line p-5";
const note = "mb-4 rounded-md border border-line bg-surface-muted px-3 py-2 text-sm font-medium";

/**
 * Segurança da conta: confirmação de e-mail e verificação em duas etapas (app autenticador).
 * Para ADMINISTRADORES as duas são obrigatórias: sem elas o painel redireciona para cá (lib/auth/dal.ts).
 */
export default async function SecurityPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const user = await loadUser("/account/seguranca");
  if (user === "unavailable") return <CatalogUnavailable />;
  const isAdmin = user.role === "ADMIN";

  let setup: { qr: string; secret: string } | null = null;
  let codesLeft = 0;
  if (user.mfaEnabled) {
    codesLeft = await recoveryCodesLeft(user.id);
  } else if (params.configurar === "1") {
    const secret = await pendingTotpSecret(user.id);
    if (secret) {
      const issuer = (await getSiteSettings()).name;
      const svg = await QRCode.toString(otpauthUri(secret, user.email, issuer), { type: "svg", margin: 1, errorCorrectionLevel: "M" });
      setup = { qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, secret: secret.replace(/(.{4})/g, "$1 ").trim() };
    }
  }

  return (
    <section aria-labelledby="seguranca" className="max-w-2xl space-y-6">
      <h2 id="seguranca" className="text-lg font-bold">Segurança da conta</h2>

      {params.admin === "1" && isAdmin && (!user.emailVerified || !user.mfaEnabled) && (
        <p role="alert" className="rounded-md border-2 border-amber-400 bg-amber-50 px-3 py-2 text-sm font-semibold">
          Para proteger a loja, o painel administrativo só abre depois que você confirmar seu e-mail e ativar a verificação em duas etapas. São dois passos rápidos, logo abaixo.
        </p>
      )}
      {params.verificado === "1" && <p role="status" className={note}>E-mail confirmado.</p>}
      {params.desativado === "1" && <p role="status" className={note}>Verificação em duas etapas desativada.</p>}
      {params.recuperacao === "1" && user.mfaEnabled && (
        <p role="alert" className="rounded-md border-2 border-amber-400 bg-amber-50 px-3 py-2 text-sm font-semibold">
          Você entrou com um código de recuperação. Restam {codesLeft}. Se perdeu o celular, desative e ative de novo a verificação para cadastrar o novo aparelho e gerar códigos novos.
        </p>
      )}

      <div className={box}>
        <h3 className="font-bold">1. E-mail</h3>
        {user.emailVerified ? (
          <p className="mt-1 text-sm text-ink-muted"><span className="font-semibold text-price">Confirmado:</span> {user.email}</p>
        ) : (
          <>
            <p className="mb-3 mt-1 text-sm text-ink-muted">
              <span className="font-semibold text-sale">Não confirmado.</span> Enviamos um link para {user.email} quando a conta foi criada. Não achou? Peça outro:
            </p>
            <ResendVerificationForm />
          </>
        )}
      </div>

      <div className={box}>
        <h3 className="font-bold">2. Verificação em duas etapas</h3>
        <p className="mt-1 text-sm text-ink-muted">
          Além da senha, o login pede um código que muda a cada 30 segundos no seu celular. Mesmo que alguém descubra sua senha, não consegue entrar.
          {isAdmin && " Obrigatória para administradores."}
        </p>

        {user.mfaEnabled ? (
          <>
            <p className="mt-3 text-sm"><span className="font-semibold text-price">Ativada.</span> Códigos de recuperação restantes: {codesLeft}.</p>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold text-sale">Desativar (ou trocar de celular)</summary>
              <div className="mt-3"><DisableTotpForm isAdmin={isAdmin} /></div>
            </details>
          </>
        ) : setup ? (
          <div className="mt-4 space-y-4">
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>Instale no celular um app autenticador: Google Authenticator, Microsoft Authenticator ou Authy (gratuitos).</li>
              <li>No app, toque em “+” / “Adicionar conta” e leia o QR code abaixo.</li>
              <li>Digite o código de 6 dígitos que o app mostrar e a sua senha.</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element -- QR gerado no servidor (data: URL), não precisa de otimização */}
            <img src={setup.qr} alt="QR code para o app autenticador" width={200} height={200} className="rounded border border-line bg-white p-2" />
            <p className="text-xs text-ink-muted">
              Não consegue ler o QR code? Digite esta chave no app: <code className="select-all rounded bg-surface-muted px-1 font-mono">{setup.secret}</code>
            </p>
            <ConfirmTotpForm />
          </div>
        ) : (
          <form action={startTotpSetupAction} className="mt-4">
            <button type="submit" className={buttonClasses("primary")}>Ativar verificação em duas etapas</button>
          </form>
        )}
      </div>
    </section>
  );
}
