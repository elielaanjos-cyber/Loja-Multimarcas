# Roadmap

## Concluído
- **v1** — Loja (homepage, catálogo, filtros, busca, produto, carrinho, favoritos) com dados locais.
- **Etapa 2** — Schema Prisma 7, migrações, seed idempotente (PostgreSQL).
- **Etapa 3** — Catálogo lido do PostgreSQL (`lib/catalog.ts`), cache com tags, Header e proxy sem dados locais, tratamento de indisponibilidade, testes de integração/outage/compatibilidade.

- **Etapa 4** — Redesign orientado à usabilidade de lojas de suplementos: identidade MINHA LOJA, cabeçalho com mega menu/busca com sugestões/mini-carrinho, cards, home, catálogo (filtros de sabor/tamanho, paginação, painel mobile), produto (barra de compra mobile), rodapé.

- **Etapa 5** — Autenticação e contas: cadastro, login, logout, recuperação de senha por e-mail, dados e senha; sessões em banco revogáveis (Argon2id), papéis `CUSTOMER`/`ADMIN`, limitação de tentativas, testes de integração/E2E/banco fora.

## Em andamento
- **Etapa 6 — Painel administrativo essencial (`/admin`): IMPLEMENTADA e PARCIALMENTE VALIDADA. NÃO concluída.**
  - [x] escrito: `requireAdmin()` + guarda no layout/páginas/actions, moldura do painel, visão geral, produtos (lista, filtros, cadastro, edição, desativação), variantes, marcas, categorias, estoque, integração com `updateTag`, seed não destrutivo, `tests/admin-integration.ts`.
  - [x] validado (executado): sintaxe de todos os `.ts/.tsx`; `tsc --strict` da camada pura; testes de validação (schemas, estoque, imagens) e testes estáticos de segurança; trava de banco local das suítes e limpeza com escopo (código revisado; os scripts só foram executados nas partes puras).
  - [ ] **não validado:** `prisma generate`, `tsc`/`lint`/`build` do projeto inteiro, `test:db`, `test:auth`, `test:admin` (todos exigem PostgreSQL), `RUN_SEED_TEST=1`, E2E de navegador e o fluxo completo no navegador.
  - [ ] só marcar como concluída quando: build + `tsc` + lint passarem, os testes de integração passarem e o fluxo cadastrar → editar → estoque → loja pública → desativar funcionar no navegador.
  - [ ] índice único parcial da variante padrão (decisão e migração), ver README.

## Pendências conhecidas (antes de produção)
- [ ] Validar as migrações escritas à mão com `prisma migrate dev` em um banco vazio (ver README).
- [ ] Testar contra um projeto Supabase real (strings de conexão, pooler, IPv6).
- [ ] Decidir se `next build` deve funcionar sem banco (exigiria renderização sob demanda, perdendo o pré-render).
- [ ] Banco fora com cache frio: status HTTP é 200 + `noindex` (limitação do PPR); reavaliar em versões futuras do Next.
- [ ] Rate limit/proteção do `/api/internal/slugs` se exposto publicamente (hoje só retorna slugs, que já são públicos).
- [ ] Fidelidade visual fina: o redesign foi feito a partir da ESTRUTURA da referência (texto), sem ver pixels/cores. Enviar capturas (home, card, produto; desktop e mobile) para refinar.
- [ ] Definir políticas comerciais reais (frete grátis, parcelamento, PIX, contato, pagamentos) e preencher `data/site.ts`; hoje nada disso é exibido.
- [ ] Imagens reais de produtos/banners; selos "Lançamento" exigem campo próprio no banco.
- [ ] Busca com sugestões via endpoint (hoje usa lista no cabeçalho).
- [ ] Autenticação: validar o envio com um provedor SMTP real; definir `AUTH_SECRET`; avaliar verificação de e-mail, troca de e-mail e 2FA; sincronizar carrinho/favoritos com a conta (IDs `pNN` são estáveis).
- [ ] Autenticação: política de privacidade/termos reais (LGPD) antes de coletar dados de clientes em produção.
- [ ] Rotacionar/substituir credenciais de teste; nunca versionar `.env`.
- [ ] Painel: revisão de segurança profissional (CSRF/Origin em produção, limites de taxa nas actions, 2FA para ADMIN) e auditoria de ações administrativas.

## Próximas etapas
1. **Validar e fechar a Etapa 6** (ver "Em andamento"); depois, em etapas próprias: revisão de segurança do painel, auditoria administrativa (`AdminAuditLog`), histórico de movimentações de estoque (`StockMovement`), upload de imagens em storage externo.
2. **Checkout, pagamento e frete** (usar `Decimal` no servidor; revalidar preço/estoque no pedido).
4. Imagens reais (storage), avaliações reais, dados nutricionais oficiais.
5. Objetivos como tabela, se precisarem ser editáveis.
