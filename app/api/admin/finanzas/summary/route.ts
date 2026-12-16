import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function monthRange(ref = new Date()): { from: string; to: string } {
  const y = ref.getUTCFullYear();
  const m = ref.getUTCMonth();
  const from = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
  return { from, to };
}

/** KPIs: comercial (vendido/cobrado/por cobrar) + P&L del período (libro). */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const admin = getSupabaseAdmin();
  const sp = new URL(req.url).searchParams;
  const def = monthRange();
  const from = sp.get("from") || def.from;
  const to = sp.get("to") || def.to;

  // ---- Comercial (cuentas corrientes) ----
  const { data: accounts } = await admin
    .from("client_accounts")
    .select("id, total_ars, status");
  const { data: payments } = await admin
    .from("account_payments")
    .select("account_id, amount_ars");

  const paidByAccount = new Map<string, number>();
  let cobradoTotal = 0;
  for (const p of payments ?? []) {
    cobradoTotal += p.amount_ars as number;
    paidByAccount.set(
      p.account_id as string,
      (paidByAccount.get(p.account_id as string) ?? 0) + (p.amount_ars as number),
    );
  }

  let vendido = 0;
  let porCobrar = 0;
  let cuentasActivas = 0;
  for (const a of accounts ?? []) {
    if (a.status === "cerrada" || a.status === "activa") vendido += a.total_ars as number;
    if (a.status === "activa") {
      cuentasActivas += 1;
      const pend = (a.total_ars as number) - (paidByAccount.get(a.id as string) ?? 0);
      if (pend > 0) porCobrar += pend;
    }
  }

  // ---- P&L del período (libro) ----
  const { data: entries } = await admin
    .from("fin_entries")
    .select("direction, amount_ars, iva_ars, occurred_at")
    .gte("occurred_at", from)
    .lte("occurred_at", to);

  let ingresos = 0;
  let egresos = 0;
  let ivaDebito = 0; // IVA de ingresos
  let ivaCredito = 0; // IVA de egresos
  for (const e of entries ?? []) {
    if (e.direction === "ingreso") {
      ingresos += e.amount_ars as number;
      ivaDebito += e.iva_ars as number;
    } else {
      egresos += e.amount_ars as number;
      ivaCredito += e.iva_ars as number;
    }
  }

  return NextResponse.json({
    comercial: { vendido, cobrado: cobradoTotal, porCobrar, cuentasActivas },
    periodo: {
      from,
      to,
      ingresos,
      egresos,
      resultado: ingresos - egresos,
      ivaDebito,
      ivaCredito,
      ivaSaldo: ivaDebito - ivaCredito,
    },
  });
}
