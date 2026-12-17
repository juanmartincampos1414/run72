-- ============================================================
-- RUN72 Business Hub — Estado del proyecto + acceso de clientes invitados
-- RUN ve todo; el cliente ve solo lo que RUN marca como compartido.
-- Ejecutar en Supabase → SQL Editor → Run. Idempotente.
-- ============================================================

-- Personas del cliente invitadas por RUN a un espacio de Hub (space_id = hub_profiles.user_id).
create table if not exists public.hub_members (
  user_id    uuid primary key,               -- usuario de Supabase Auth
  space_id   uuid not null references public.hub_profiles(user_id) on delete cascade,
  email      text,
  invited_by text,
  created_at timestamptz not null default now()
);
create index if not exists hub_members_space_idx on public.hub_members (space_id);

-- Un proyecto por espacio (puede haber más de uno: ej. una segunda etapa).
create table if not exists public.hub_projects (
  id             uuid primary key default gen_random_uuid(),
  space_id       uuid not null references public.hub_profiles(user_id) on delete cascade,
  name           text not null,
  stage          int  not null default 1 check (stage between 1 and 10),
  headline       text,
  summary        text,
  share_overview boolean not null default false,  -- etapa, titular y resumen visibles para el cliente
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists hub_projects_space_idx on public.hub_projects (space_id);

create table if not exists public.hub_project_items (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.hub_projects(id) on delete cascade,
  section     text not null check (section in ('estado','pendiente','cronograma','decision','enlace','costo')),
  title       text not null,
  detail      text,
  owner       text,
  status      text not null default 'pendiente' check (status in ('listo','en_curso','pendiente','bloqueado')),
  when_label  text,
  url         text,
  shared      boolean not null default false,  -- visible para el cliente
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists hub_project_items_project_idx on public.hub_project_items (project_id, section, sort);

alter table public.hub_members enable row level security;
alter table public.hub_projects enable row level security;
alter table public.hub_project_items enable row level security;
-- Sin policies: todo el acceso pasa por API routes con service role (igual que el resto del Hub).

drop trigger if exists hub_projects_touch on public.hub_projects;
create trigger hub_projects_touch before update on public.hub_projects
  for each row execute function public.touch_updated_at();
drop trigger if exists hub_project_items_touch on public.hub_project_items;
create trigger hub_project_items_touch before update on public.hub_project_items
  for each row execute function public.touch_updated_at();

-- Solo el servidor (service role) accede: se quitan los permisos por defecto de los roles del navegador.
revoke all on public.hub_members, public.hub_projects, public.hub_project_items from anon, authenticated;
