-- Seguimiento comercial de leads: marcar los que requieren una acción tuya
-- y archivar los que ya no tienen nada pendiente (ganados/perdidos/cerrados).
-- Correr en Supabase SQL Editor. Es aditivo e idempotente.

alter table leads
  add column if not exists needs_followup boolean default false, -- "⭐ tengo que hacer algo con esto"
  add column if not exists archived boolean default false,        -- fuera de la vista activa
  add column if not exists archived_at timestamptz;               -- cuándo se archivó

-- Índices para filtrar rápido la bandeja activa
create index if not exists idx_leads_archived on leads (archived);
create index if not exists idx_leads_needs_followup on leads (needs_followup);
