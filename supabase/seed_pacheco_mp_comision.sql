-- ============================================================================
-- Mercado Pago (cuenta principal) + comisión del anticipo — Refrigeración Pacheco
-- El anticipo entró por Mercado Pago. Pagaron $1.725.000 y se acreditaron
-- $1.714.650 → comisión MP = $10.350 = 0,6%. La cuenta corriente acredita el
-- total pagado ($1.725.000) y la comisión se registra como EGRESO del libro.
-- Idempotente. Correr en el SQL Editor de Supabase.
-- ============================================================================

-- El cobro del anticipo fue por Mercado Pago (no transferencia directa).
update public.account_payments
   set method = 'mercadopago'
 where id = 'b0000000-0000-4000-8000-000000000001';

-- El ingreso espejo del cobro, también por Mercado Pago.
update public.fin_entries
   set method = 'mercadopago'
 where payment_id = 'b0000000-0000-4000-8000-000000000001';

-- Egreso: comisión Mercado Pago (0,6%) sobre el anticipo.
insert into public.fin_entries
  (id, direction, category, description, amount_ars, iva_ars, occurred_at, method, account_id, payment_id)
values
  ('c0000000-0000-4000-8000-000000000002', 'egreso', 'comisiones',
   'Comisión Mercado Pago (0,6%) — anticipo Refrigeración Pacheco',
   10350, 0, '2026-12-15', 'mercadopago',
   'a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;
