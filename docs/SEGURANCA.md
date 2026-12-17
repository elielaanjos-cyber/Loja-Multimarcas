# Segurança: o que configurar fora do código

O código já traz as proteções. Algumas dependem de configurações que só o dono da loja pode fazer, na hospedagem
(ex.: Vercel) e no Supabase. Faça na ordem abaixo. Onde aparece "variável de ambiente": na Vercel é
**Project → Settings → Environment Variables** (marque "Production"); depois de mudar, faça um novo deploy.

## 1. Variáveis obrigatórias

| Variável | Valor |
|---|---|
| `AUTH_SECRET` | Um segredo longo e aleatório. Gere em https://generate-secret.vercel.app/32 ou com `openssl rand -base64 32`. **Não mude depois** (trocar desliga os apps autenticadores já configurados). |
| `NEXT_PUBLIC_SITE_URL` | O endereço do site com https, ex.: `https://www.minhaloja.com.br` (sem barra no fim). |
| `SMTP_URL` e `MAIL_FROM` | O serviço de envio de e-mail (ex.: Resend, Brevo, Amazon SES). Sem isso ninguém confirma o e-mail nem recupera a senha. |
| `ADMIN_EMAILS` | O seu e-mail (o que vai usar para entrar no painel). |

## 2. Supabase (banco de dados)

1. **Criptografia obrigatória**: Project Settings → Database → *SSL Configuration* → ligue **Enforce SSL on incoming connections**.
2. **Certificado**: na mesma tela, clique em **Download certificate**. Abra o arquivo `.crt` num bloco de notas, copie tudo
   (de `-----BEGIN CERTIFICATE-----` até `-----END CERTIFICATE-----`) e cole como valor da variável `DATABASE_SSL_CA`.
3. **Desligar a API automática**: Project Settings → *Data API* → desligue (**Disable Data API**) ou tire `public` de *Exposed schemas*.
   A loja não usa essa API; com ela ligada, o Supabase publica as tabelas na internet. (A migração nova também liga o RLS
   em todas as tabelas, que bloqueia essa API mesmo se ficar ligada.)
4. Na variável `DIRECT_URL`, acrescente `?sslmode=require` no final do endereço.
5. Aplique as migrações novas: `npx prisma migrate deploy` (no seu computador, com o `.env` apontando para o Supabase).

## 3. Anti-robô (Cloudflare Turnstile, grátis)

1. Crie uma conta em https://dash.cloudflare.com → menu **Turnstile** → **Add widget**.
2. Nome: o da loja. Domínio: o seu (ex.: `minhaloja.com.br`). Modo: **Managed**.
3. Copie a *Site Key* para `NEXT_PUBLIC_TURNSTILE_SITE_KEY` e a *Secret Key* para `TURNSTILE_SECRET_KEY`. Faça um novo deploy.

## 4. Depois do deploy: proteger a sua conta de administrador

1. Entre no site com o seu e-mail. Se a conta ainda não existe, crie em `/cadastro` e clique no link do e-mail de confirmação.
   Se já existe, vá em **Minha conta → Segurança** e, se aparecer "Não confirmado", clique em "Reenviar e-mail de confirmação".
2. Abra `/admin`. O site vai levar você a **Minha conta → Segurança** para ativar a **verificação em duas etapas**:
   instale no celular o Google Authenticator (ou Microsoft Authenticator / Authy), leia o QR code e digite o código.
3. **Guarde os 10 códigos de recuperação** (papel ou gerenciador de senhas). Eles servem se você perder o celular.
4. Confira quem é administrador. No Supabase, em **SQL Editor**, rode:
   ```sql
   select email, "emailVerifiedAt", "totpEnabledAt", "createdAt" from users where role = 'ADMIN';
   ```
   Se aparecer um e-mail que não é seu, rebaixe com `npm run user:role -- email@estranho.com CUSTOMER`.

## 5. Se o site NÃO estiver na Vercel

Se houver um nginx/Caddy/Cloudflare na frente do app, defina `TRUSTED_PROXY_COUNT` com o número de proxies
(um nginx = 1; Cloudflare + nginx = 2). Nunca deixe o `next start` exposto direto na internet: sempre atrás de um proxy com https.

## Problemas comuns

- **Perdi o celular e os códigos de recuperação**: `npm run user:2fa-reset -- seu@email.com` (no computador com o `.env` do banco). Depois ative de novo.
- **Os e-mails não chegam**: confira `SMTP_URL`, `MAIL_FROM` e `NEXT_PUBLIC_SITE_URL` (em produção, sem ela, os e-mails não são enviados) e a pasta de spam.
- **Erro de certificado ao conectar no banco**: o conteúdo de `DATABASE_SSL_CA` precisa ser o certificado inteiro, incluindo as linhas BEGIN/END.
