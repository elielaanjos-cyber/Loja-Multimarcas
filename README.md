# MINHA LOJA — e-commerce multimarcas

Next.js 16 (Cache Components) · React 19 · TypeScript · Tailwind CSS 4 · Prisma 7 · PostgreSQL.
O catálogo é lido do **PostgreSQL**. Os dados atuais são **de demonstração** (`isDemo = true`, SKUs `DEMO-…`).

## Início rápido (banco local)
```bash
npm install
cp .env.example .env           # ajuste DATABASE_URL e DIRECT_URL (ver abaixo)
npx prisma migrate deploy      # aplica as migrações (ou `npm run db:migrate` em desenvolvimento)
npm run db:generate            # gera o Prisma Client em ./generated/prisma
npm run db:seed                # cria marcas, categorias, produtos e variações DEMO que ainda não existem (nunca sobrescreve nem apaga)
npm run dev                    # http://localhost:3000
```
Produção: `npm run build && npm start`. **O `next build` precisa de um PostgreSQL acessível** (as páginas são
pré-renderizadas com dados do banco). `tsc`, `eslint` e `prisma generate` NÃO precisam de banco nem de `.env`.

## Variáveis de ambiente
| Variável | Usada por | Para quê |
|---|---|---|
| `DATABASE_URL` | app (runtime, `lib/db.ts`) | Conexão do app. No Supabase: pooler em modo transação (porta 6543). |
| `DIRECT_URL` | CLI do Prisma (`prisma.config.ts`: migrate, seed) | Conexão direta ou *session pooler* (porta 5432). Migrações não devem passar por pooler em modo transação. |
| `DATABASE_POOL_MAX` | app (opcional, padrão 5) | Conexões por instância. |
| `NEXT_PUBLIC_SITE_URL` | metadados/sitemap | URL pública. |

Prisma 7: a URL **não** fica no `schema.prisma`. Não existe `directUrl`: a CLI lê `DIRECT_URL` e o app usa `DATABASE_URL`
via `@prisma/adapter-pg`. `.env` é ignorado pelo Git; só o `.env.example` é versionado.

## Supabase
1. Crie um projeto em supabase.com e copie as *connection strings* (Project Settings → Database).
2. `DATABASE_URL` = *Transaction pooler* (6543). `DIRECT_URL` = conexão direta, ou *Session pooler* (5432) se sua rede não tiver IPv6.
3. `npx prisma migrate deploy` e `npm run db:seed`.
> As strings do `.env.example` seguem o formato usual do Supabase, mas **não foram testadas contra um projeto real**
> (o ambiente de desenvolvimento não tinha acesso ao Supabase). Confira na documentação atual.

## Banco local vs remoto
- **Local**: PostgreSQL 16 (Docker ou nativo). `DATABASE_URL` = `DIRECT_URL` = `postgresql://usuario:senha@localhost:5432/loja_dev`.
- **Remoto (Supabase)**: use as duas URLs distintas acima. Nunca rode `db:seed` em produção com dados reais sem revisar: ele grava produtos `isDemo`.
- Migrações novas: edite `prisma/schema.prisma` e rode `npm run db:migrate -- --name descricao`.

## Migrações — leia antes do primeiro deploy
As migrações em `prisma/migrations/` foram **escritas à mão** (o ambiente onde o projeto foi desenvolvido não conseguia baixar o
binário `schema-engine` do Prisma) e aplicadas a um PostgreSQL 16 local. Antes de usar em produção, em um banco **vazio** rode
`npx prisma migrate dev`: se ele reportar *drift* ou pedir uma migração nova, há diferença entre o SQL e o schema. Alternativa:
apague `prisma/migrations/` e gere a migração oficial com `npx prisma migrate dev --name init` (reaplicando os `CHECK` de
`20261102000100_add_check_constraints`, que o Prisma não expressa).

## Arquitetura de dados
```
Componentes/páginas  →  lib/catalog.ts  →  lib/catalog-queries.ts  →  lib/db.ts (Prisma + adapter-pg)  →  PostgreSQL
                         (cache, tags)      (consultas puras)           lib/catalog-mappers.ts (Prisma → tipos da UI)
```
- **Só `lib/catalog.ts`** é usado pela aplicação (`getBrands`, `getCategories`, `getGoals`, `getBrand`, `getCategory`,
  `getProducts`, `getProductBySlug`, `getRelatedProducts`, `getSlugManifest`). Componentes não conhecem o Prisma.
- **Modelo**: `Brand`, `Category`, `Product`, `ProductVariant` (tamanho × sabor, preço `Decimal(10,2)`, `stock` nulo = desconhecido,
  `isDefault` = variação de vitrine). O preço da UI é **por tamanho**; preços diferentes por sabor dentro do mesmo tamanho não são representados.
- **IDs `p01…p26` são estáveis** (carrinho e favoritos do navegador dependem deles). Não os reutilize nem renumere.
- **Campos sem dado real ficam nulos** (nota, estoque, nutrição, ingredientes, modo de uso, parcelamento) e a UI mostra "não informado". Não invente.
- **Objetivos** (`getGoals`) são uma lista fixa em `data/categories.ts` (sem tabela). Marcas/categorias/produtos em `data/` servem **apenas de entrada do seed**.

## Cache (Cache Components)
- Cada leitura usa `use cache` + `cacheLife({ stale: 60, revalidate: 300, expire: 3600 })`: renova a cada 5 min, nunca serve dado com mais de 1 h.
- Tags: `catalog`, `catalog:brands|categories|products|slugs`, `catalog:product:<slug>` (`lib/catalog-cache.ts`).
- **Invalidação** (futuro painel): Server Action → `updateTag("catalog")`; Route Handler/webhook → `revalidateCatalog()` (`revalidateTag(tag, "max")`).
- **Funções em cache nunca lançam**: devolvem um resultado; falhas têm vida de ~1 s e o erro é lançado fora do cache. Motivo: no Next 16.4.3,
  um erro lançado dentro de `use cache` durante o render retomado do PPR deixava a resposta aberta para sempre. Não "simplifique" isso.

## Slugs inexistentes e indisponibilidade
- `proxy.ts` (sem Prisma) devolve **404 real** consultando `/api/internal/slugs`, em memória (TTL 60 s; sem chamada HTTP para slug válido).
  Slug ausente de um manifesto com >10 s é confirmado com um refresh antes do 404 (janela de falso 404 para produto novo: ~10 s).
  Falha do manifesto ⇒ **fail-open**: a página decide. `notFound()` nas páginas continua como proteção final.
- **Banco fora ≠ 404.** Páginas `[slug]` mostram "Não foi possível carregar esta página" com `noindex`; as pré-renderizadas seguem servidas
  (stale-while-revalidate). Limitação do PPR: nesse caso o status HTTP é 200 (o shell já foi enviado); o `noindex` evita indexação.
- Logs registram só `operação + tipo + código` do erro; nunca host, usuário ou senha.

## Testes
```bash
npm run lint && npx tsc --noEmit
npm run test:db                       # integração do catálogo no PostgreSQL vs baseline (44 verificações)
npm run build && npm start &          # servidor de produção em :3000
python3 tests/e2e.py                  # navegador desktop+mobile (58 verificações; Python + Playwright)
python3 tests/cart-compat.py          # carrinho/favoritos salvos pela v1 continuam válidos
npm run test:auth                     # integração de autenticação no PostgreSQL (29 verificações)
sh tests/run-auth-e2e.sh              # E2E de autenticação com SMTP local e build de produção (56 verificações)
CONFIRM_STOP_LOCAL_POSTGRES=1 python3 tests/auth-outage.py   # autenticação com o banco fora (15 verificações). PARA o PostgreSQL local (cluster inteiro): exige confirmação; comando em PG_CTL_CMD
npm run test:admin                    # painel administrativo no PostgreSQL (Etapa 6; RUN_SEED_TEST=1 também prova que o seed não sobrescreve)
sh tests/outage.sh up                 # 404 reais com o banco no ar
# pare o PostgreSQL, reinicie o servidor (cache frio) e rode:
sh tests/outage.sh down               # banco fora: nunca 404, UI de erro, noindex, resposta completa
```
`tests/fixtures/baseline-catalog.json` é o catálogo da v1 (de `data/`), usado para provar equivalência com o banco.

**Segurança dos testes (leia antes de rodar):** as suítes de integração **escrevem** no banco.
- `tests/helpers/safe-test-db.ts` (TS) e `tests/safe_db.py` (Python) **recusam** rodar se `DATABASE_URL`/`DIRECT_URL` não apontarem para um PostgreSQL **local** (`localhost`, `127.0.0.1`, `::1` ou socket), se o nome do banco contiver `prod` ou se `NODE_ENV=production`. Imprimem só host/porta/banco, nunca credenciais. Não existe variável que desligue a trava.
- Cada execução apaga **somente o que ela mesma criou**: registros rastreados por ID e com prefixo único por execução, e as chaves de rate limit (HMAC) das identidades dela. Nada de "apagar todos os `@example.test`" nem "limpar todo o `AuthRateLimit`". A limpeza roda também quando um teste falha ou com Ctrl+C; com `kill -9` os registros ficam com o prefixo impresso no início da execução.
- `test:db` valida o catálogo **semente** (26 produtos demo, contagens exatas): rode só em banco de desenvolvimento populado pelo seed e **sem produtos cadastrados pelo painel**; não rode junto com `test:admin`. Ele altera temporariamente `p25`, `p20`, `p01` e a marca `dark-lab` e restaura o estado **original** capturado antes.
- Os scripts E2E encerram apenas o processo da porta de teste (nunca `pkill next-server`) e limpam apenas as linhas de rate limit desta execução. Exigem `lsof` ou `fuser` para encerrar o servidor de teste.


## Autenticação e contas de clientes
Cadastro, login por e-mail e senha, logout, recuperação de senha por e-mail, edição de dados e troca de senha. Páginas: `/cadastro`, `/login`,
`/esqueci-senha`, `/redefinir-senha`, `/account` (resumo), `/account/dados`, `/account/senha`.

**Arquitetura (sessões em banco, padrão do guia do Next 16; sem Auth.js/JWT):**
- `lib/auth/service.ts`: regras (sem APIs do Next, testável direto no banco). `lib/auth/actions.ts`: Server Actions. `lib/auth/dal.ts`: **única** porta de verificação de acesso.
- **Senhas**: Argon2id (`@node-rs/argon2`, 19 MiB / 2 passes / 1 thread). Mínimo 10 caracteres, máximo 128, sem regras artificiais de composição; recusa senhas comuns, repetidas e derivadas do e-mail/nome.
- **Sessão**: token aleatório de 256 bits no cookie `__Host-session` (produção; `session` em dev): `HttpOnly`, `Secure` (produção), `SameSite=Lax`, `Path=/`, 30 dias. No banco fica só o **SHA-256** do token. Expira em 30 dias (absoluto) ou 14 dias sem uso; máximo 10 sessões por usuário.
  Trocar/redefinir a senha derruba as outras sessões; "Sair de todos os dispositivos" na conta.
- **Autorização**: papel `CUSTOMER`/`ADMIN` em `User.role`. `loadUser(returnTo, role)` (DAL) revalida a sessão no banco a cada página/ação. O `proxy.ts` só faz checagem otimista (sem cookie → `/login?next=…`).
  Promover alguém a ADMIN (o cadastro público nunca cria administradores): `npm run user:role -- email@exemplo.com ADMIN`.
- **Defesas**: mensagem única para "senha errada" e "e-mail inexistente" (com hash fictício para igualar o tempo); limite de tentativas por e-mail e por IP (`AuthRateLimit`, independe de a conta existir:
  login 5/15 min por e-mail e 20/15 min por IP; cadastro 10/h por IP; recuperação 3/h por e-mail); `next` restrito a caminhos internos; resposta da recuperação idêntica exista a conta ou não;
  token de recuperação só em hash, validade 1 h, uso único; Server Actions com verificação de Origin nativa do Next (CSRF); cabeçalhos `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; telas de auth `no-store` + `noindex`.
- **Cabeçalho**: o item "Entrar / Olá, Maria" é o único trecho dinâmico (`<Suspense>`); o resto da loja segue pré-renderizado.

**Configuração** (`.env`): `AUTH_SECRET` (**obrigatório em produção**; `openssl rand -base64 32`), `SMTP_URL` e `MAIL_FROM` para e-mail. Sem `SMTP_URL`: em desenvolvimento o e-mail (com o link) aparece no console;
**em produção o envio falha de forma explícita** e nunca registra o link em log. Atrás de proxy/CDN, repasse `X-Forwarded-For` (usado para o limite por IP) e, se o host público diferir do interno,
configure `serverActions.allowedOrigins` no `next.config.ts`.

**Limites conhecidos**
- O cadastro informa "e-mail já cadastrado" (UX); a enumeração por aí é limitada por IP. Login e recuperação não revelam a existência da conta.
- Não há verificação de e-mail (`User.emailVerifiedAt` está reservado), troca de e-mail, 2FA nem login social.
- Com cookie revogado/inválido a rota protegida responde 200 com redirecionamento embutido no stream (sem nenhum dado do usuário); o 307 real do `proxy` só ocorre sem cookie.
- Carrinho e favoritos continuam no `localStorage` (não são vinculados à conta).
- Não foi testado envio por um provedor SMTP real (só contra um servidor SMTP local de teste).
- `AUTH_SECRET` em dev usa um valor fixo inseguro; defina um segredo real em qualquer ambiente exposto.

**Regras que não podem ser quebradas** (aprendidas em testes): (1) páginas com `[slug]` leem `params` dentro de `<Suspense>` (senão a regeneração após `revalidatePath` retorna HTTP 500);
(2) `getAuthState` chama `unstable_rethrow` (senão engole o sinal interno do PPR); (3) o catálogo de `Header`/`Footer` fica sob `<Suspense>`; (4) nada na camada de auth lança erro no render dinâmico (devolve estado).

## Painel administrativo (Etapa 6)

> **Estado de validação (Etapa 6): implementada, parcialmente validada, NÃO concluída.**
> O ambiente onde o código foi escrito não tinha `node_modules`, PostgreSQL nem internet. O que foi **executado de verdade** até agora:
> (a) análise sintática de todos os `.ts`/`.tsx` com o compilador do TypeScript (0 erros); (b) `tsc --strict` na camada pura (`lib/admin/schemas|stock|images|params|constants` e `lib/auth/schemas`) contra os tipos do Zod v4;
> (c) os testes de validação (dinheiro, variante, produto, imagens, nutrição, marca/categoria, estoque) e os 4 testes **estáticos** de segurança (toda Server Action começa com `requireAdmin()`; só `actions.ts` importa o serviço; nenhum `delete`; páginas e layout exigem ADMIN), com verificação por mutação;
> (d) a trava de banco local das suítes. **Nunca foram executados:** `prisma generate`, `tsc`/`lint`/`build` do projeto inteiro, qualquer teste que use PostgreSQL, o navegador. Rode a sequência de validação abaixo antes de confiar no painel.

**Acesso:** `/admin` (somente usuários `ADMIN`). Sem sessão → `/login?next=/admin`; `CUSTOMER` → redirecionado para `/`.
Telas: `/admin` (visão geral), `/admin/produtos`, `/admin/produtos/novo`, `/admin/produtos/[id]` (edição + variantes), `/admin/marcas`, `/admin/categorias`, `/admin/estoque`.

**Promover um usuário a ADMIN** (não existe administrador padrão nem cadastro público de admin):
1. A pessoa se cadastra normalmente em `/cadastro`.
2. `npm run user:role -- email@exemplo.com ADMIN` (use `CUSTOMER` para rebaixar). O papel é lido do banco a cada requisição: rebaixar vale na hora.

**Como usar**
- *Cadastrar produto:* Produtos → Novo produto. Preencha nome, marca, categoria, descrição e a **primeira variante** (SKU, preço, estoque). Slug vazio é gerado do nome.
  Produtos novos são **reais** (`isDemo = false`) e entram no **fim** da ordem do catálogo. Salvar leva à edição, onde se adicionam as demais variantes.
- *Variantes (tamanho × sabor):* na edição do produto. SKU único; combinação tamanho+sabor única por produto; **uma variante padrão ativa** por produto (define o preço de vitrine);
  um produto ativo sempre mantém ao menos uma variante ativa. O **preço é único por tamanho** (é assim que o catálogo público o exibe): ao salvar uma variante, as outras do mesmo tamanho recebem o mesmo preço e preço promocional (o painel avisa quando isso acontece).
- *Estoque:* `/admin/estoque` (ou o campo de cada variante). **Vazio = "não informado"; `0` = sem estoque.** Nunca negativo (validação no servidor + `CHECK` do banco).
  "Estoque baixo" = de 1 a `LOW_STOCK_THRESHOLD` (5; `lib/admin/constants.ts`). Não há histórico de movimentações nesta etapa.
- *Marcas e categorias:* cadastro e edição nas respectivas telas. **Não há exclusão**: desative. Marca/categoria inativa oculta os produtos vinculados na loja (o painel avisa quantos); o banco ainda impede apagar marca/categoria com produtos (`ON DELETE RESTRICT`).
- *Desativar produto/variante:* desativação lógica (continua no banco; ids `pNN`, carrinhos e favoritos continuam válidos). O painel nunca apaga registros.
- *Imagens:* **por referência**, uma por linha (a primeira é a principal): URL `http(s)` ou caminho de `public/` (ex.: `/produtos/whey.jpg`, conferido no servidor). Não há upload nem Base64 no banco.
  URLs externas são exibidas sem otimização do `next/image` (`unoptimized`), para um domínio não configurado não derrubar a página. Prefira arquivos em `public/` até haver um storage.
  *Storage futuro (pendente, exige credenciais):* Supabase Storage ou Cloudinary, com upload feito por Server Action usando chave **só no servidor** (nunca `NEXT_PUBLIC_*`); o painel passaria a gravar a URL devolvida no mesmo campo `images`.

**Arquitetura**
- `lib/auth/admin.ts` → `requireAdmin()`: sessão + papel `ADMIN` no servidor, **sem redirecionar nem lançar** (devolve `{ ok:false, reason }`). `lib/auth/admin-policy.ts` tem a política pura (testável).
  Páginas usam `loadUser(path, "ADMIN")`; **toda Server Action** começa com `requireAdmin()` (uma action é um POST público: não depende de página nem do `proxy.ts`, que só faz checagem otimista de cookie).
- `lib/admin/queries.ts`: leituras **sem cache**, enxergam inativos e não lançam `CatalogDataError`. `lib/admin/service.ts`: escrita em transações, sem APIs do Next, **sem nenhum `delete`**.
  `lib/admin/actions.ts`: Server Actions (guarda → Zod → serviço → `expireCatalogNow()` + `revalidatePath("/admin","layout")`). `lib/admin/schemas.ts`: validação (Zod). Acesso ao banco continua só via `getDb()`.
- **Cache:** `expireCatalogNow()` (`lib/catalog-cache.ts`) chama `updateTag(CATALOG_TAGS.all)`; a loja pública relê o banco na próxima requisição. `Suspense`/pré-renderização públicas não foram alterados.
- **Layouts:** as páginas públicas foram movidas para o grupo de rotas `app/(shop)` (as URLs **não mudam**) para que `/admin` tenha moldura própria, sem cabeçalho/rodapé da loja (`components/layout/ShopChrome.tsx`). `app/not-found.tsx` usa a mesma moldura.
- **Seed:** `prisma/seed.ts` agora **só cria** o que não existe (nunca sobrescreve produtos, preços, imagens, estoque nem apaga variantes) e não roda em produção sem `ALLOW_DEMO_SEED=1`.

**Limites conhecidos**
- O manifesto de slugs do `proxy.ts` é em memória por instância: um produto/slug **novo pode responder 404 por até ~10 s**; o conteúdo do catálogo em si reflete a alteração logo após a invalidação.
- A unicidade da variante padrão (uma por produto) é garantida pela aplicação, dentro de transações. **Pendente:** índice único parcial no PostgreSQL
  (`CREATE UNIQUE INDEX "product_variants_one_default_idx" ON "product_variants" ("productId") WHERE "isDefault" = true;`). Não foi criado porque o Prisma pode tratá-lo como divergência
  de schema em `migrate dev` e não foi possível testar aqui; avalie localmente (e confirme que não há produtos com duas padrão antes).
- Não há histórico de movimentações de estoque, auditoria administrativa, upload de imagens, nem logs de atividade (fora do escopo desta etapa; por isso o painel não mostra "atividades recentes").
- Avaliações/nota (`ratingAverage`/`ratingCount`) **não** são editáveis no painel: nada é inventado.
- Categoria não tem imagem no modelo (só `icon`, de uma lista fixa em `CategoryIcon`).
- Carrinho e favoritos vivem no navegador (`localStorage`); o painel preserva os ids, mas não há como "ver" carrinhos.

**Validar (na ordem)** — confirme antes que `DATABASE_URL` aponta para o banco **local de desenvolvimento** (as suítes recusam qualquer outro)
```bash
npm install && npx prisma generate
npx tsc --noEmit && npm run lint
npx prisma migrate deploy            # nenhuma migração nova nesta etapa
npm run db:seed                      # opcional, só em banco de desenvolvimento
npm run test:db && npm run test:auth # regressão: catálogo e autenticação
npm run test:admin                   # painel (RUN_SEED_TEST=1 para provar o seed não destrutivo; mexe temporariamente em p01 e restaura)
npm run build && npm start &         # e: python3 tests/e2e.py && python3 tests/cart-compat.py
npm run user:role -- voce@exemplo.com ADMIN   # depois: entrar e percorrer o roteiro manual
```
*Roteiro manual:* entrar como ADMIN → `/admin` → Marcas e Categorias (criar) → Produtos → Novo (com 1ª variante, imagem por URL e estoque) → editar e adicionar variantes de outro tamanho/sabor →
Estoque (alterar) → abrir o produto na loja pública (`Ver na loja`) → desativar e confirmar que sai do catálogo → entrar como CUSTOMER e confirmar que `/admin` redireciona e que um POST direto às actions é recusado.

## Identidade visual e design (referência: lógica de navegação de grandes lojas de suplementos)
A interface segue a **organização e usabilidade** de uma loja de suplementos moderna (cabeçalho compacto com busca central, barra escura de
navegação com mega menu, carrossel, vitrines, filtros laterais, mini-carrinho), com identidade própria. Não há logotipo, textos, fotos nem
elementos protegidos de terceiros.
- **Tokens** (`app/globals.css`): `--brand` (preto), `--accent`/`--sale` (vermelho de destaque e promoções), superfícies e linhas. Fonte Inter hospedada localmente (`@fontsource-variable/inter`, sem Google Fonts).
- **Nome e conteúdo comercial** (`data/site.ts`): `name` ("MINHA LOJA"), `benefits`, `contact`, `paymentMethods`, `freeShippingThreshold`, redes sociais e dados legais.
- **Alegações comerciais só aparecem quando configuradas com dados REAIS.** Padrão: nenhuma política é exibida (sem frete grátis, desconto no PIX, parcelamento,
  cashback, selos ou notas). `freeShippingThreshold: null` ⇒ sem barra de frete grátis no mini-carrinho; `contact`/`paymentMethods` vazios ⇒ não aparecem no rodapé;
  parcelamento só aparece se o produto tiver dados reais; avaliações só quando existirem.
- **Banners** (`data/banners.ts`): hoje gradientes; substitua por imagens das campanhas.
- **Navegação**: `components/layout/DesktopNav.tsx` (dropdowns por CSS: hover e foco de teclado), `SearchBox.tsx` (sugestões), `CartDrawer.tsx` (mini-carrinho), `MobileMenu.tsx`.
- **Catálogo**: filtros por categoria, marca, objetivo, sabor, tamanho/peso (derivados das variações no banco), promoção, mais vendidos e preço; ordenação; 12 por página (`PAGE_SIZE`, parâmetro `pg`).
  Rótulos de tamanho vêm de `ProductVariant.size`.
- **Escala**: as sugestões de busca recebem a lista de produtos no cabeçalho (adequado para centenas de itens). Com um catálogo grande, troque por um endpoint de busca.

## Estrutura
`app/` rotas (`(shop)` = loja pública, `admin` = painel) · `components/` UI · `lib/` dados/cache/erros · `hooks/` carrinho e favoritos (localStorage) · `types/` ·
`data/` seeds e conteúdo institucional · `prisma/` schema, migrações e seed · `proxy.ts` · `tests/`.

## Identidade visual
Tokens em `app/globals.css`; nome e textos legais em `data/site.ts`; banners em `data/banners.ts`.

## Notas do Next.js 16
Cache Components: `new Date()` e APIs de runtime exigem `"use cache"` ou `<Suspense>`. Consulte `node_modules/next/dist/docs/` antes de
alterar convenções. Ver `AGENTS.md`.
