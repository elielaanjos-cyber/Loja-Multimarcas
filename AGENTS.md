<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Regras de segurança do projeto (não quebre)

- **Toda tabela nova** criada numa migração precisa de `ALTER TABLE "<tabela>" ENABLE ROW LEVEL SECURITY;` na mesma migração (o Supabase expõe o schema `public` pela API dele; ver `prisma/migrations/20261217030100_enable_row_level_security`).
- **Toda Server Action do painel** começa com `requireAdmin()` e, ao gravar, chama `recordAdminAction(...)` (`lib/admin/audit.ts`).
- **Limites de tentativa** usam `reserve()` (`lib/auth/rate-limit.ts`), nunca "contar e depois gravar". IP só por `clientIpFrom()` (`lib/auth/client-ip.ts`).
- **ADMIN** só por `ADMIN_EMAILS` com e-mail confirmado ou por `npm run user:role`. O painel exige e-mail confirmado + verificação em duas etapas (`adminSetupPending`).
- **Nada de HTML vindo do banco**: sem `dangerouslySetInnerHTML` com texto do painel; links do painel passam por `validateHref`, imagens por `validateImageRef` (só https).
- **Checkout (quando existir)**: o preço, a promoção, o frete e o estoque são SEMPRE recalculados no servidor a partir do banco (`Decimal`), pelo id da variante.
  O carrinho no `localStorage` guarda preços só para exibição: nunca envie esses valores para o pagamento. Pagamento só por provedor externo (sem dados de cartão no nosso servidor),
  com confirmação por webhook assinado.
