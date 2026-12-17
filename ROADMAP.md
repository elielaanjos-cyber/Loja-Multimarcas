# Roadmap

## Concluído
- **v1** — Loja (homepage, catálogo, filtros, busca, produto, carrinho, favoritos) com dados locais.
- **Etapa 2** — Schema Prisma 7, migrações, seed idempotente (PostgreSQL).
- **Etapa 3** — Catálogo lido do PostgreSQL (`lib/catalog.ts`), cache com tags, Header e proxy sem dados locais, tratamento de indisponibilidade, testes de integração/outage/compatibilidade.

- **Etapa 4** — Redesign orientado à usabilidade de lojas de suplementos: identidade MINHA LOJA, cabeçalho com mega menu/busca com sugestões/mini-carrinho, cards, home, catálogo (filtros de sabor/tamanho, paginação, painel mobile), produto (barra de compra mobile), rodapé.

- **Etapa 5** — Autenticação e contas: cadastro, login, logout, recuperação de senha por e-mail, dados e senha; sessões em banco revogáveis (Argon2id), papéis `CUSTOMER`/`ADMIN`, limitação de tentativas, testes de integração/E2E/banco fora.

- **Etapa 6** — Painel administrativo essencial (`/admin`). Validada em 07/12/2026 num PostgreSQL 16 local com Next 16.5.0: `prisma generate`, `tsc`, lint e `build` sem erros;
  `prisma migrate diff` entre o banco migrado e o `schema.prisma` sem diferença (sem drift); `test:db` 44/44, `test:auth` 29/29, `test:admin` 35/35 (36/36 com `RUN_SEED_TEST=1`);
  `e2e.py` 58/58, `cart-compat.py` sem falhas, `run-auth-e2e.sh` sem falhas; fluxo no navegador (cadastro → promover a ADMIN → novo produto → loja pública → estoque → desativar) funcionando.

- **Etapa 7** — Painel completo para o dono da loja: banners da home, aparência (nome, logotipo, cores), faixas do topo, contatos/rodapé, textos da home e das páginas institucionais, upload de imagens (guardadas no PostgreSQL), exclusão de produtos/variantes/marcas/categorias, acesso de administrador por `ADMIN_EMAILS`.

## Em andamento
- [ ] Índice único parcial da variante padrão (decisão e migração), ver README.
- [ ] Produto recém-criado pode responder 404 logo após salvar (janela do manifesto de slugs do `proxy.ts`) e, nessa situação, a página do produto desativado pode continuar servida até o cache renovar. Visto no navegador com Next 16.4.3 e 16.5.0; investigar.

## Pendências conhecidas (antes de produção)
- [x] Migrações escritas à mão conferidas: `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` após `migrate deploy` não gera diferença.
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
1. Em etapas próprias: revisão de segurança do painel, auditoria administrativa (`AdminAuditLog`), histórico de movimentações de estoque (`StockMovement`), upload de imagens em storage externo.
2. **Checkout, pagamento e frete** (usar `Decimal` no servidor; revalidar preço/estoque no pedido; nunca confiar no preço guardado no carrinho do navegador; ver "Regras de segurança" no AGENTS.md).
4. Imagens reais (storage), avaliações reais, dados nutricionais oficiais.
5. Objetivos como tabela, se precisarem ser editáveis.
