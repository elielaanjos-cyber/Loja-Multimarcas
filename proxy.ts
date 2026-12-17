import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { infoPages, siteConfig } from "@/data/site";
import { SESSION_COOKIE } from "@/lib/auth/constants";

/**
 * Devolve 404 REAL (e não 200 + "não encontrado") para slugs inexistentes, evitando soft 404.
 * Sem Prisma aqui: consulta um manifesto leve em /api/internal/slugs, guardado em memória.
 *
 * Garantias:
 *  - Slug válido: nenhuma chamada HTTP (manifesto em memória, TTL 60 s). Só há fetch na 1ª requisição
 *    da instância ou quando o manifesto expira.
 *  - Falha do banco/manifesto => FAIL-OPEN: a requisição segue e a PÁGINA decide (notFound() ou erro 500).
 *    Indisponibilidade nunca é interpretada como "não existe".
 *  - Slug ausente de um manifesto com mais de 10 s é confirmado com um refresh antes de dar 404
 *    (janela máxima de falso 404 para um produto recém-criado: ~10 s).
 *  - O manifesto NUNCA é buscado num endereço escolhido pelo visitante: o cabeçalho Host pode ser forjado, e um Host
 *    falso faria o proxy baixar uma lista de outro servidor e guardá-la para todos (produtos reais dando 404).
 *    Só usa o Host do pedido se ele for o domínio oficial (NEXT_PUBLIC_SITE_URL), o da implantação na Vercel ou localhost.
 */
type Section = "products" | "categories" | "brands";
type Manifest = Record<Section, Set<string>>;

const TTL_MS = 60_000;
const MISS_REFRESH_AFTER_MS = 10_000;
const infoSlugs = new Set(infoPages.map((p) => p.slug));

let cached: { at: number; sets: Manifest } | null = null;
let inflight: Promise<Manifest | null> | null = null;

function loadManifest(origin: string): Promise<Manifest | null> {
  inflight ??= (async () => {
    try {
      const res = await fetch(new URL("/api/internal/slugs", origin), {
        cache: "no-store",
        headers: { "x-slug-manifest": "1" },
        signal: AbortSignal.timeout(1_500),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as Record<Section, string[]>;
      const sets: Manifest = {
        products: new Set(data.products),
        categories: new Set(data.categories),
        brands: new Set(data.brands),
      };
      cached = { at: Date.now(), sets };
      return sets;
    } catch {
      return null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function manifestOrigin(request: NextRequest): string {
  const official = new URL(siteConfig.url);
  const host = request.nextUrl.hostname;
  const trusted = host === official.hostname || LOCAL_HOSTS.has(host) || (!!process.env.VERCEL_URL && host === process.env.VERCEL_URL);
  return trusted ? request.nextUrl.origin : official.origin;
}

function notFound(request: NextRequest) {
  // Rota inexistente de propósito: o Next renderiza app/not-found.tsx com status 404.
  return NextResponse.rewrite(new URL("/pagina-nao-encontrada", request.url), { status: 404 });
}

function decode(value: string | undefined): string | undefined {
  try {
    return value === undefined ? undefined : decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

/**
 * Guarda OTIMISTA de /account e /admin: sem cookie de sessão, vai para o login. Só isso. A validade da sessão
 * e o papel ADMIN são conferidos no banco em cada página (loadUser) e em cada Server Action (requireAdmin);
 * este proxy NÃO é uma garantia de autorização.
 */
function guardSession(request: NextRequest) {
  if (request.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url);
}

const isGuarded = (path: string) =>
  path === "/account" || path.startsWith("/account/") || path === "/admin" || path.startsWith("/admin/");

export async function proxy(request: NextRequest) {
  if (isGuarded(request.nextUrl.pathname)) return guardSession(request);
  const [, section, rawSlug] = request.nextUrl.pathname.split("/");
  const slug = decode(rawSlug);
  if (!slug) return notFound(request);
  if (section === "info") return infoSlugs.has(slug) ? NextResponse.next() : notFound(request);

  const key = section as Section;
  const fresh = cached && Date.now() - cached.at < TTL_MS;
  let manifest = fresh ? cached!.sets : await loadManifest(manifestOrigin(request));
  if (!manifest) return NextResponse.next(); // fail-open
  if (manifest[key].has(slug)) return NextResponse.next();

  if (cached && Date.now() - cached.at > MISS_REFRESH_AFTER_MS) {
    manifest = await loadManifest(manifestOrigin(request));
    if (!manifest) return NextResponse.next(); // fail-open
    if (manifest[key].has(slug)) return NextResponse.next();
  }
  return notFound(request);
}

export const config = {
  matcher: ["/products/:slug", "/categories/:slug", "/brands/:slug", "/info/:slug", "/account/:path*", "/admin/:path*"],
};
