import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { balanceOf, ACCOUNT_STATUSES, TAX_MODES } from "@/lib/finanzas";

export const dynamic = "force-dynamic";

/** Detalle de una cuenta corriente con sus pagos y el lead vinculado. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const admin = getSupabaseAdmin();

  const { data: account, error } = await admin
    .from("client_accounts")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !account) {
    return NextResponse.json({ error: "Cuenta no encontrada." }, { status: 404 });
  }

  const { data: payments } = await admin
    .from("account_payments")
    .select("*")
    .eq("account_id", id)
    .order("paid_at", { ascending: false });

  let lead: { id: string; name: string | null; slug: string | null } | null = null;
  if (account.lead_id) {
    const { data } = await admin
      .from("leads")
      .select("id, name, slug")
      .eq("id", account.lead_id)
      .single();
    lead = data ?? null;
  }

  const { paid_ars, balance_ars } = balanceOf(account.total_ars, payments ?? []);
  return NextResponse.json({
    account: { ...account, paid_ars, balance_ars, payments: payments ?? [] },
    lead,
  });
}

/** Edita campos de la cuenta corriente. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const b = await req.json().catch(() => ({}));

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof b.name === "string" && b.name.trim()) patch.name = b.name.trim();
  if ("contact" in b) patch.contact = (b.contact ?? "").trim() || null;
  if ("notes" in b) patch.notes = (b.notes ?? "").trim() || null;
  if ("total_ars" in b) patch.total_ars = Math.round(Number(b.total_ars) || 0);
  if (TAX_MODES.includes(b.tax_mode)) patch.tax_mode = b.tax_mode;
  if (ACCOUNT_STATUSES.includes(b.status)) patch.status = b.status;
  if ("lead_id" in b) patch.lead_id = b.lead_id || null;
  if ("hub_user_id" in b) patch.hub_user_id = b.hub_user_id || null;

  const { error } = await getSupabaseAdmin()
    .from("client_accounts")
    .update(patch)
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Borra la cuenta corriente (y sus pagos por cascade). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const { error } = await getSupabaseAdmin().from("client_accounts").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
