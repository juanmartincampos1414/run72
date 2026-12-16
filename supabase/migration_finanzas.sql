-- ============================================================
-- RUN72 — Finanzas & Comercial (cuentas corrientes + contabilidad)
-- Ejecutar en Supabase → SQL Editor → Run. Idempotente.
--
-- Modelo:
--   client_accounts   = cuenta corriente por cliente/proyecto (precio acordado)
--   account_payments  = cobros de esa cuenta (anticipo, saldo, cuotas…)
--   fin_entries       = libro de la empresa (ingresos y egresos, IVA) → P&L
--
-- Todo el acceso pasa por el service-role (API /api/admin/finanzas/*).
-- RLS activada SIN políticas públicas = nadie más que el service-role entra.
-- Montos en enteros de ARS (pesos), igual que leads.subtotal_ars.
-- ============================================================

-- ---------- Cuenta corriente (header por cliente) ----------
create table if not exists public.client_accounts (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid references public.leads(id) on delete set null,
  hub_user_id uuid,                                  -- vínculo al Hub (credenciales/docs); null = aún interno
  name        text not null,                         -- cliente / empresa
  contact     text,                                  -- whatsapp / email de referencia
  total_ars   bigint not null default 0,             -- precio acordado del trabajo
  tax_mode    text not null default 'sin_iva'
              check (tax_mode in ('sin_iva','mas_iva','iva_incluido')),
  status      text not null default 'activa'
              check (status in ('activa','cerrada','pausada')),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists client_accounts_lead_idx on public.client_accounts(lead_id);
create index if not exists client_accounts_status_idx on public.client_accounts(status);

-- ---------- Cobros de la cuenta corriente ----------
create table if not exists public.account_payments (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid not null references public.client_accounts(id) on delete cascade,
  kind             text not null default 'otro'
                   check (kind in ('anticipo','saldo','cuota','otro')),
  amount_ars       bigint not null,
  method           text not null default 'transferencia'
                   check (method in ('transferencia','mercadopago','efectivo','cheque','otro')),
  paid_at          date not null default current_date,
  reference        text,                             -- nro de operación / comprobante
  comprobante_path text,                             -- archivo en Storage (opcional)
  notes            text,
  created_at       timestamptz not null default now()
);

create index if not exists account_payments_account_idx on public.account_payments(account_id);
create index if not exists account_payments_paid_idx on public.account_payments(paid_at);

-- ---------- Libro de la empresa: ingresos y egresos ----------
create table if not exists public.fin_entries (
  id               uuid primary key default gen_random_uuid(),
  direction        text not null check (direction in ('ingreso','egreso')),
  category         text not null default 'otros',
  description      text,
  amount_ars       bigint not null default 0,        -- neto (sin IVA)
  iva_ars          bigint not null default 0,        -- IVA del comprobante
  occurred_at      date not null default current_date,
  method           text,
  account_id       uuid references public.client_accounts(id) on delete set null,
  payment_id       uuid references public.account_payments(id) on delete set null,
  comprobante_path text,
  created_at       timestamptz not null default now()
);

create index if not exists fin_entries_dir_idx on public.fin_entries(direction);
create index if not exists fin_entries_occurred_idx on public.fin_entries(occurred_at);
create index if not exists fin_entries_account_idx on public.fin_entries(account_id);

-- ---------- RLS (sin políticas → solo service-role) ----------
alter table public.client_accounts  enable row level security;
alter table public.account_payments enable row level security;
alter table public.fin_entries      enable row level security;

-- ============================================================
-- SEED — Primer trabajo vendido: Refrigeración Pacheco (Mónica)
-- Precio final $3.450.000 sin IVA · anticipo 50% transferido.
-- UUIDs fijos + ON CONFLICT DO NOTHING = correr varias veces no duplica.
-- Ajustá la fecha del anticipo (paid_at) si fue otra.
-- ============================================================
insert into public.client_accounts (id, lead_id, name, contact, total_ars, tax_mode, status, notes)
values (
  'a0000000-0000-4000-8000-000000000001',
  'e647f0f3-ad63-4679-912a-4c6c6d6ffe02',
  'Refrigeración Pacheco — Mónica',
  '11 2722-2206',
  3450000,
  'sin_iva',
  'activa',
  'Primer trabajo vendido de RUN. Gestión (reemplazo EasySoft) + web. Garantía 3 meses, código a nombre del cliente.'
)
on conflict (id) do nothing;

insert into public.account_payments (id, account_id, kind, amount_ars, method, paid_at, notes)
values (
  'b0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'anticipo',
  1725000,
  'transferencia',
  date '2026-12-15',
  '50% de anticipo'
)
on conflict (id) do nothing;

-- Refleja el cobro en el libro de la empresa (ingreso).
insert into public.fin_entries (id, direction, category, description, amount_ars, iva_ars, occurred_at, method, account_id, payment_id)
values (
  'c0000000-0000-4000-8000-000000000001',
  'ingreso',
  'cobro_cliente',
  'Anticipo 50% — Refrigeración Pacheco (Mónica)',
  1725000,
  0,
  date '2026-12-15',
  'transferencia',
  'a0000000-0000-4000-8000-000000000001',
  'b0000000-0000-4000-8000-000000000001'
)
on conflict (id) do nothing;
