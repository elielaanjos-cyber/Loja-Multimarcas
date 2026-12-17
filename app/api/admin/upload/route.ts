import { ADMIN_DENIAL_MESSAGES, requireAdmin } from "@/lib/auth/admin";
import { recordAdminAction } from "@/lib/admin/audit";
import { saveMedia } from "@/lib/admin/media";
import { MEDIA_MAX_BYTES } from "@/lib/admin/media-format";

/**
 * Upload de imagem do painel (multipart: `file`, e opcionais `width`/`height` medidos no navegador).
 * Route Handler (e não Server Action) para não esbarrar no limite de 1 MB do corpo das actions.
 * Guardas: mesma origem (CSRF) → ADMIN no banco → formato detectado pelos bytes → tamanho.
 */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const json = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json(403, { message: "Origem não permitida." });
  const auth = await requireAdmin();
  if (!auth.ok) return json(auth.reason === "unavailable" ? 503 : auth.reason === "unauthenticated" ? 401 : 403, { message: ADMIN_DENIAL_MESSAGES[auth.reason] });

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MEDIA_MAX_BYTES + 64 * 1024) return json(413, { message: "Imagem muito grande (máximo 8 MB)." });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json(400, { message: "Envio inválido." });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { message: "Nenhum arquivo enviado." });
  const num = (key: string) => Number(form.get(key) ?? 0) || undefined;
  try {
    const result = await saveMedia({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), width: num("width"), height: num("height") });
    if (!result.ok) return json(400, { message: result.message });
    await recordAdminAction("Enviou imagem", result.url);
    return json(200, { url: result.url });
  } catch (error) {
    console.error(`[upload] falha: ${(error as Error).name}`);
    return json(500, { message: "Não foi possível salvar a imagem agora. Tente novamente." });
  }
}
