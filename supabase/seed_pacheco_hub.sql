-- ============================================================================
-- Seed Fase 2 — Business Hub de Refrigeración Pacheco (Mónica)
-- Crea el espacio de Hub interno (sin login del cliente), lo vincula a la cuenta
-- corriente y deja el andamiaje de credenciales del proyecto.
-- Idempotente. Correr en el SQL Editor de Supabase.
--
-- Arquitectura definida por RUN para este proyecto:
--   Stack: Next.js + Turso (libSQL) + Vercel  (patrón reusable RUN)
--   Entregables: (1) Gestión a medida (reemplazo EasySoft)  (2) Web nueva
--   Repo dedicado · base Turso propia · deploy en Vercel
-- Los secretos (password_enc/notes_enc) se cargan desde el admin (UI) al
-- provisionar, porque el cifrado necesita HUB_VAULT_KEY (sólo en prod).
-- ============================================================================

-- 1) Espacio de Hub (suspended = sin acceso del cliente todavía)
insert into public.hub_profiles (user_id, company_name, email, subscription_status)
values ('d0000000-0000-4000-8000-000000000001', 'Refrigeración Pacheco', null, 'suspended')
on conflict (user_id) do nothing;

-- 2) Vincular el Hub a la cuenta corriente de Mónica
update public.client_accounts
   set hub_user_id = 'd0000000-0000-4000-8000-000000000001',
       updated_at = now()
 where id = 'a0000000-0000-4000-8000-000000000001'
   and hub_user_id is null;

-- 3) Andamiaje de credenciales del proyecto (sin secretos: se completan al provisionar)
insert into public.hub_credentials (id, user_id, service_name, username, email, url)
values
  ('e1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'GitHub — repo del proyecto', null, null, 'https://github.com'),
  ('e1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001',
   'Vercel — hosting (gestión + web)', null, null, 'https://vercel.com'),
  ('e1000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000001',
   'Turso — base de datos (gestión)', null, null, 'https://turso.tech'),
  ('e1000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001',
   'Dominio — web Refrigeración Pacheco', null, null, null),
  ('e1000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000001',
   'Gestión — admin (Mónica)', 'monica', null, null),
  ('e1000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000001',
   'Email del proyecto', null, null, null)
on conflict (id) do nothing;
