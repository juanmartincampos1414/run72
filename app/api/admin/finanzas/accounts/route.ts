import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { balanceOf, ACCOUNT_STATUSES, TAX_MODES } from "@/lib/finanzas";

export const dynamic = "force-dynamic";

/** Lista las cuentas corrientes con saldo calculado. */
export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const admin = getSupabaseAdmin();

  const { data: accounts, error } = await admin
    .from("client_accounts")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: payments } = await admin
    .from("account_payments")
    .select("account_id, amount_ars");

  const byAccount = new Map<string, number[]>();
  for (const p of payments ?? []) {
    const arr = byAccount.get(p.account_id as string) ?? [];
    arr.push(p.amount_ars as number);
    byAccount.set(p.account_id as string, arr);
  }

  const result = (accounts ?? []).map((a) => {
    const pays = (byAccount.get(a.id) ?? []).map((amount_ars) => ({ amount_ars }));
    const { paid_ars, balance_ars } = balanceOf(a.total_ars, pays);
    return { ...a, paid_ars, balance_ars };
  });

  return NextResponse.json({ accounts: result });
}

/** Crea una cuenta corriente (cliente / proyecto vendido). */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await req.json().catch(() => ({}));

  const name = String(b.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "Falta el nombre del cliente." }, { status: 400 });

  const total_ars = Math.round(Number(b.total_ars) || 0);
  const tax_mode = TAX_MODES.includes(b.tax_mode) ? b.tax_mode : "sin_iva";
  const status = ACCOUNT_STATUSES.includes(b.status) ? b.status : "activa";

  const { data, error } = await getSupabaseAdmin()
    .from("client_accounts")
    .insert({
      name,
      contact: (b.contact ?? "").trim() || null,
      lead_id: b.lead_id || null,
      total_ars,
      tax_mode,
      status,
      notes: (b.notes ?? "").trim() || null,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
