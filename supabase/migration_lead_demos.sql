-- Registro de DEMOS por lead (Motor reusable).
-- Cada demo es una app aparte montada en run72.app/projects/<slug> (patrón Multi-Zone).
-- Esta tabla la vincula al lead, guarda la info de negocio y permite PRENDER/APAGAR
-- la visibilidad para el cliente con un toggle (`enabled`). El middleware de Run72
-- lee `enabled` por slug para gatear el acceso a /projects/<slug>.
create extension if not exists pgcrypto;

create table if not exists lead_demos (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete set null,
  slug text unique not null,            -- coincide con el rewrite de next.config (ej. "iprot")
  title text,
  tagline text,
  url text,                             -- link que ve el cliente (run72.app/projects/<slug>)
  enabled boolean not null default true,
  info jsonb not null default '{}'::jsonb,  -- info de negocio valiosa (resumen, highlights, simulado, pendiente, identidades, guion, repo…)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lead_demos_lead on lead_demos(lead_id);
create index if not exists idx_lead_demos_slug on lead_demos(slug);
