-- ============================================================================
-- Activar Row-Level Security (RLS) en todas las tablas de `public`.
-- Resuelve el aviso de Supabase "Table publicly accessible / rls_disabled_in_public".
--
-- POR QUÉ ES SEGURO EN RUN:
--   - Toda la lectura/escritura de datos pasa por el SERVICE_ROLE
--     (lib/supabase/admin.ts → getSupabaseAdmin). El service_role IGNORA RLS,
--     así que la app sigue funcionando igual.
--   - El anon key (lib/supabase/client.ts y server.ts) se usa SOLO para Auth
--     (login / leer la sesión), nunca para .from() sobre tablas.
--   - Con RLS activado y SIN políticas, el rol anónimo queda denegado por defecto
--     → nadie con la URL + anon key puede leer/editar las tablas. Eso es lo que
--     queremos.
--
-- Correr en Supabase → SQL Editor. Es idempotente.
-- ============================================================================

do $$
declare
  r record;
begin
  for r in
    select tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security;', r.tablename);
  end loop;
end $$;

-- Verificación: todas deberían quedar con rowsecurity = true.
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
