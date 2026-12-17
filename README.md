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
| `NEXT_PUBLIC_SITE_URL` | metadados/sitemap, links dos e-mails | URL pública **https** (ex.: `https://www.minhaloja.com.br`). Em produção, sem ela (e fora da Vercel) os e-mails de senha/confirmação não são enviados. |
| `DATABASE_SSL_CA` | app (opcional, recomendado) | Certificado do Supabase (Settings → Database → SSL Configuration → Download). Com ele a conexão é criptografada **e** o servidor é conferido. Sem ele: criptografada sem conferir. |
| `AUTH_SECRET` | app (**obrigatório em produção**) | Segredo das chaves de limite, do cookie de dispositivo e da cifra do 2FA. `openssl rand -base64 32`. Trocar invalida os apps autenticadores (ver `user:2fa-reset`). |
| `ADMIN_EMAILS` | app | E-mail(s) do dono. Viram ADMIN só depois de **confirmar o e-mail**. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | app | Verificação anti-robô (Cloudflare Turnstile, grátis) no cadastro, login e recuperação. Sem as duas, fica desligada (aviso no log em produção). |
| `TRUSTED_PROXY_COUNT` | app (opcional, padrão 1) | Quantos proxies de confiança há na frente do app (Vercel ou um nginx = 1; Cloudflare + nginx = 2). Define qual IP do `X-Forwarded-For` vale para os limites de tentativas. |
| `ARGON2_MAX_CONCURRENCY` / `ARGON2_MAX_QUEUE` | app (opcional, 4 / 32) | Cálculos de senha simultâneos por instância e fila máxima (proteção contra sobrecarga). |

Prisma 7: a URL **não** fica no `schema.prisma`. Não existe `directUrl`: a CLI lê `DIRECT_URL` e o app usa `DATABASE_URL`
via `@prisma/adapter-pg`. `.env` é ignorado pelo Git; só o `.env.example` é versionado.

## Supabase
1. Crie um projeto em supabase.com e copie as *connection strings* (Project Settings → Database).
2. `DATABASE_URL` = *Transaction pooler* (6543). `DIRECT_URL` = conexão direta, ou *Session pooler* (5432) se sua rede não tiver IPv6.
3. `npx prisma migrate deploy` e `npm run db:seed`.
4. **Segurança** (ver também `docs/SEGURANCA.md`): a migração `enable_row_level_security` liga o RLS em todas as tabelas (a API automática do Supabase deixa de enxergá-las; o app não é afetado).
   Em Settings → API, desligue a *Data API* (o app não usa). Em Settings → Database → SSL Configuration, ligue *Enforce SSL* e baixe o certificado para `DATABASE_SSL_CA`.
   Adicione `?sslmode=require` ao `DIRECT_URL` (CLI do Prisma).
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
Cadastro com confirmação de e-mail, login por e-mail e senha (com verificação em duas etapas opcional para clientes e obrigatória para ADMIN), logout,
recuperação de senha por e-mail, edição de dados e troca de senha. Páginas: `/cadastro`, `/verificar-email`, `/login`, `/login/verificacao`,
`/esqueci-senha`, `/redefinir-senha`, `/account` (resumo), `/account/dados`, `/account/senha`, `/account/seguranca`.

**Arquitetura (sessões em banco, padrão do guia do Next 16; sem Auth.js/JWT):**
- `lib/auth/service.ts`: regras (sem APIs do Next, testável direto no banco). `lib/auth/actions.ts`: Server Actions. `lib/auth/dal.ts`: **única** porta de verificação de acesso.
- **Senhas**: Argon2id (`@node-rs/argon2`, 19 MiB / 2 passes / 1 thread). Mínimo 10 caracteres, máximo 128, sem regras artificiais de composição; recusa senhas comuns, repetidas e derivadas do e-mail/nome.
- **Sessão**: token aleatório de 256 bits no cookie `__Host-session` (produção; `session` em dev): `HttpOnly`, `Secure` (produção), `SameSite=Lax`, `Path=/`, 30 dias. No banco fica só o **SHA-256** do token. Expira em 30 dias (absoluto) ou 14 dias sem uso; máximo 10 sessões por usuário.
  **ADMIN: 12 h no máximo e 2 h sem uso** (conferido a cada pedido, inclusive em sessões abertas antes da promoção).
- **Confirmação de e-mail**: o cadastro NÃO entra sozinho; envia um link (48 h, uso único, só o hash no banco) e mostra a mesma mensagem exista o e-mail ou não (o dono de um e-mail já cadastrado recebe um aviso). A página do link confirma por botão (POST). Redefinir a senha pelo link também confirma o e-mail.
- **Verificação em duas etapas (TOTP)**: app autenticador (RFC 6238), segredo cifrado com AES-256-GCM (chave derivada de `AUTH_SECRET`), código não reutilizável, 10 códigos de recuperação de uso único (só hash). Ativar exige senha + código e derruba as outras sessões. No login, a senha certa só cria um desafio (cookie `__Host-mfa`, 10 min, 5 códigos); limite de 5 códigos/15 min e 20/dia por conta. Celular perdido sem códigos: `npm run user:2fa-reset -- email`.
  Trocar/redefinir a senha derruba as outras sessões; "Sair de todos os dispositivos" na conta.
- **Autorização**: papel `CUSTOMER`/`ADMIN` em `User.role`. `loadUser(returnTo, role)` (DAL) revalida a sessão no banco a cada página/ação. O `proxy.ts` só faz checagem otimista (sem cookie → `/login?next=…`).
  Promover alguém a ADMIN (o cadastro público nunca cria administradores): `npm run user:role -- email@exemplo.com ADMIN`, ou `ADMIN_EMAILS` (só com e-mail confirmado; todos os administradores recebem um e-mail quando surge um novo).
  **O painel só abre para ADMIN com e-mail confirmado E verificação em duas etapas ativa** (senão, `/admin` leva a `/account/seguranca`).
- **Defesas**: mensagem única para "senha errada" e "e-mail inexistente" (com hash fictício para igualar o tempo); limite de tentativas por e-mail e por IP (`AuthRateLimit`, independe de a conta existir:
  login 5/15 min por e-mail e 20/15 min por IP; cadastro 10/h por IP; recuperação 3/h por e-mail). O limite é **atômico** (cada pedido reserva a tentativa antes de contar: rajadas simultâneas não passam)
  e o IP vem do `X-Forwarded-For` acrescentado pelo proxy de confiança (`TRUSTED_PROXY_COUNT`), nunca do que o visitante escreve; IPv6 conta por /64.
  **Dispositivo conhecido** (cookie `__Host-device` assinado, por e-mail): o navegador onde a conta já entrou tem limite próprio, então errar a senha do dono de propósito não o tranca para fora.
  Anti-robô (Turnstile) no cadastro, login e recuperação; cálculos Argon2 limitados por instância (fila cheia = "muitas tentativas").
  `next` restrito a caminhos internos; resposta da recuperação idêntica exista a conta ou não; token de recuperação só em hash, validade 1 h, uso único; Server Actions com verificação de Origin nativa do Next (CSRF);
  cabeçalhos CSP, HSTS (produção), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, sem `X-Powered-By`; telas de auth `no-store` + `noindex`.
- **Cabeçalho**: o item "Entrar / Olá, Maria" é o único trecho dinâmico (`<Suspense>`); o resto da loja segue pré-renderizado.

**Configuração** (`.env`): `AUTH_SECRET` (**obrigatório em produção**; `openssl rand -base64 32`), `SMTP_URL` e `MAIL_FROM` para e-mail. Sem `SMTP_URL`: em desenvolvimento o e-mail (com o link) aparece no console;
**em produção o envio falha de forma explícita** e nunca registra o link em log. Atrás de proxy/CDN, repasse `X-Forwarded-For` (usado para o limite por IP) e, se o host público diferir do interno,
configure `serverActions.allowedOrigins` no `next.config.ts`.

**Limites conhecidos**
- Não há troca de e-mail nem login social. Clientes podem entrar antes de confirmar o e-mail (só ADMIN exige).
- A CSP permite scripts inline (`'unsafe-inline'`): exigência do Next com páginas pré-renderizadas (PPR não aceita nonce). Ainda bloqueia scripts e frames de outros sites e o envio de formulários para fora.
- Com cookie revogado/inválido a rota protegida responde 200 com redirecionamento embutido no stream (sem nenhum dado do usuário); o 307 real do `proxy` só ocorre sem cookie.
- Carrinho e favoritos continuam no `localStorage` (não são vinculados à conta).
- Não foi testado envio por um provedor SMTP real (só contra um servidor SMTP local de teste).
- `AUTH_SECRET` em dev usa um valor fixo inseguro; defina um segredo real em qualquer ambiente exposto.

**Regras que não podem ser quebradas** (aprendidas em testes): (1) páginas com `[slug]` leem `params` dentro de `<Suspense>` (senão a regeneração após `revalidatePath` retorna HTTP 500);
(2) `getAuthState` chama `unstable_rethrow` (senão engole o sinal interno do PPR); (3) o catálogo de `Header`/`Footer` fica sob `<Suspense>`; (4) nada na camada de auth lança erro no render dinâmico (devolve estado).

## Painel do dono da loja — como acessar e o que dá para mudar

**Acessar:** abra `https://SEU-SITE/admin`. Só entram contas com papel **ADMIN** (a senha é a da sua conta, com as mesmas proteções do login da loja).

**Criar o seu acesso (uma vez só):**
1. No `.env` (ou nas variáveis de ambiente da hospedagem), coloque o seu e-mail: `ADMIN_EMAILS="voce@exemplo.com"` (vários: separe por vírgula) e reinicie o site. O envio de e-mail (`SMTP_URL`/`MAIL_FROM`) precisa estar configurado.
2. Entre em `/cadastro` e crie a conta com **esse mesmo e-mail**. Abra o e-mail de confirmação e clique em "Confirmar meu e-mail": a conta vira ADMIN.
   Se alguém já tiver cadastrado o seu e-mail, use "Esqueci minha senha": a redefinição pelo link confirma o e-mail, derruba quem estiver logado e, no próximo login, você vira ADMIN.
3. Em `/admin` o site leva você a **Minha conta → Segurança** para ativar a verificação em duas etapas (app autenticador no celular). Guarde os códigos de recuperação.
4. Esqueceu a senha? "Esqueci minha senha" no `/login`. Perdeu o celular e os códigos? `npm run user:2fa-reset -- voce@exemplo.com`. Alternativa sem variável: `npm run user:role -- email@exemplo.com ADMIN`.

**O que dá para ajustar sem mexer em código**
| Tela | O que faz |
|---|---|
| Produtos | Criar, editar, **excluir** ou desativar; preço, promoção, estoque, marca, categoria, descrição, tamanhos/sabores e **fotos enviadas do computador/celular** (reordenar, trocar, remover). |
| Marcas / Categorias | Criar, editar, desativar e excluir (só quando não têm produtos). Logotipo da marca por upload. |
| Estoque | Quantidades de todas as variações numa tela só. |
| Banners | Carrossel principal e banners menores da home: imagem (computador e celular), textos, botão/link, cor de fundo, ordem (setas), esconder ou excluir. |
| Aparência e textos | Nome da loja, logotipo, **cores** do site, faixa rolante de avisos, frete grátis ("falta R$ X"), campanha com contagem regressiva, vantagens da home, seção "Sobre", telefone, WhatsApp, e-mail, redes sociais, formas de pagamento, razão social/CNPJ/endereço. |
| Páginas | Texto de "Sobre nós", "Trocas e devoluções", políticas etc. (linha em branco = novo parágrafo; `# ` = subtítulo; `- ` = lista). |
| Imagens | Galeria de tudo que foi enviado: copiar link, ver onde está em uso, apagar as não usadas. |

As alterações aparecem na loja na hora (o cache é expirado ao salvar).

**Onde ficam os dados:** tudo no mesmo PostgreSQL do catálogo. Tabelas novas (migração `add_site_content`): `banners`, `site_settings` (configurações em JSON, validadas por `lib/site/settings-schema.ts`; sem nada gravado valem os padrões de `data/site.ts`) e `media_files` (imagens enviadas).
As **imagens ficam no banco** e são servidas em `/media/<id>` com cache de 1 ano (o conteúdo de um id nunca muda). Assim o upload funciona em qualquer hospedagem (Vercel, VPS, PC) sem disco persistente nem conta em serviço de storage. As fotos são reduzidas no navegador antes do envio (lado maior até 1600 px; banners 2400 px; WEBP), o que costuma dar 100–500 KB por foto; limite de 8 MB por arquivo. Só JPG, PNG, WEBP, GIF e AVIF (o formato é conferido pelos bytes; SVG é recusado).
Se um dia o volume de imagens crescer muito (milhares), vale mover para um storage (Supabase Storage/Cloudinary) mantendo o mesmo campo de URL.

**Registro de ações:** cada alteração feita no painel (produtos, estoque, banners, configurações, exclusões, upload) e a entrada de um novo ADMIN ficam em `admin_audit_logs` (quem, o quê, item, IP, quando; guardado por ~1 ano) e aparecem em "Atividade recente no painel" na Visão geral.

**Segurança:** toda Server Action nova começa com `requireAdmin()` (teste estático cobre `lib/admin/actions.ts` e `lib/admin/content-actions.ts`); o upload (`/api/admin/upload`) confere a origem (CSRF) e o papel ADMIN antes de ler o arquivo. Exclusões definitivas ficam em `lib/admin/content-service.ts` (o `lib/admin/service.ts` continua sem apagar nada) e pedem confirmação na tela.
Excluir um produto apaga as variações; carrinhos já salvos no navegador de clientes apenas deixam de achá-lo (prefira **Desativar** se o produto pode voltar).

## Painel administrativo (Etapa 6)

> **Estado de validação (Etapa 6): concluída.** Todas as suítes e o fluxo no navegador passaram num PostgreSQL 16 local (detalhes em `ROADMAP.md`).
> Para os testes de navegador e o cadastro com `npm start`, defina `AUTH_SECRET` (sem ele o cadastro falha em produção, de propósito).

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
- *Desativar produto/variante:* desativação lógica (continua no banco; ids `pNN`, carrinhos e favoritos continuam válidos). Para apagar de vez, use "Excluir" (pede confirmação).
- *Imagens:* **upload** pelo painel (ver "Painel do dono da loja" acima) ou link `http(s)`/caminho de `public/` (conferido no servidor).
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
- **Tokens** (`app/globals.css`): `--brand` (azul do cabeçalho), `--brand-strong` (faixas do topo), `--buy` (botões de compra, verde), `--price` (preço, verde),
  `--sale` (etiquetas de desconto e "Ofertas"), superfícies e linhas. Fonte Arial (do sistema); fundo das páginas em `--page` (cinza claro, cartões brancos).
- **Faixas do topo** (`components/layout/TopBars.tsx`, configuradas em `data/site.ts`): frete grátis com "falta R$ X" (só com `freeShippingThreshold` real),
  avisos rolantes (`announcements`) e barra de campanha com contagem regressiva (`campaign`, `null` = oculta; some sozinha ao passar de `endsAt`).
  As faixas ficam FORA do `<Suspense>` do cabeçalho: dentro dele, o PPR quebrava a retomada do trecho dinâmico da conta ("Expected the resume to render…").
- **Nome e conteúdo comercial** (`data/site.ts`): `name` ("MINHA LOJA"), `benefits`, `contact`, `paymentMethods`, `freeShippingThreshold`, redes sociais e dados legais.
- **Alegações comerciais só aparecem quando configuradas com dados REAIS.** Padrão: nenhuma política é exibida (sem frete grátis, desconto no PIX, parcelamento,
  cashback, selos ou notas). `freeShippingThreshold: null` ⇒ sem barra de frete grátis no mini-carrinho; `contact`/`paymentMethods` vazios ⇒ não aparecem no rodapé;
  parcelamento só aparece se o produto tiver dados reais; avaliações só quando existirem.
- **Banners**: editáveis no painel (`/admin/banners`); os iniciais vêm da migração `add_site_content`.
- **Navegação**: `components/layout/DesktopNav.tsx` (dropdowns por CSS: hover e foco de teclado), `SearchBox.tsx` (sugestões), `CartDrawer.tsx` (mini-carrinho), `MobileMenu.tsx`.
- **Catálogo**: filtros por categoria, marca, objetivo, sabor, tamanho/peso (derivados das variações no banco), promoção, mais vendidos e preço; ordenação; 12 por página (`PAGE_SIZE`, parâmetro `pg`).
  Rótulos de tamanho vêm de `ProductVariant.size`.
- **Escala**: as sugestões de busca recebem a lista de produtos no cabeçalho (adequado para centenas de itens). Com um catálogo grande, troque por um endpoint de busca.

## Estrutura
`app/` rotas (`(shop)` = loja pública, `admin` = painel) · `components/` UI · `lib/` dados/cache/erros · `hooks/` carrinho e favoritos (localStorage) · `types/` ·
`data/` seeds e conteúdo institucional · `prisma/` schema, migrações e seed · `proxy.ts` · `tests/`.

## Identidade visual
Tokens em `app/globals.css` (as cores escolhidas no painel sobrescrevem `--brand`, `--buy`, `--sale` e `--price`); nome, textos e banners editáveis em `/admin` (padrões em `data/site.ts`).

## Notas do Next.js 16
Cache Components: `new Date()` e APIs de runtime exigem `"use cache"` ou `<Suspense>`. Consulte `node_modules/next/dist/docs/` antes de
alterar convenções. Ver `AGENTS.md`.
