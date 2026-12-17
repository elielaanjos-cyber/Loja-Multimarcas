-- Liga o RLS (Row Level Security) em TODAS as tabelas do schema da aplicação, sem nenhuma política.
--
-- Por quê: no Supabase, as tabelas do schema "public" ficam expostas automaticamente pela API REST/GraphQL do
-- próprio Supabase (papéis "anon" e "authenticated"). Com RLS ligado e nenhuma política, essa API não lê nem grava
-- nada. A aplicação NÃO é afetada: ela conecta como o dono das tabelas (o papel que roda as migrações), e o dono
-- não passa pelo RLS (não usamos FORCE ROW LEVEL SECURITY).
--
-- Em PostgreSQL comum (sem Supabase) isto também é inofensivo. Tabelas criadas em migrações futuras precisam
-- repetir o "ENABLE ROW LEVEL SECURITY" (ver AGENTS.md).
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = current_schema() LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', current_schema(), r.tablename);
  END LOOP;
END $$;

-- Defesa extra: tira qualquer permissão dos papéis da API do Supabase (só existem lá) nas tabelas atuais e futuras.
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', current_schema(), api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', current_schema(), api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM %I', current_schema(), api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM %I', current_schema(), api_role);
    END IF;
  END LOOP;
END $$;
