import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { PAYMENT_KINDS, PAYMENT_METHODS } from "@/lib/finanzas";

export const dynamic = "force-dynamic";

/** Registra un cobro en la cuenta corriente y lo refleja en el libro (ingreso). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id: accountId } = await ctx.params;
  const b = await req.json().catch(() => ({}));

  const amount_ars = Math.round(Number(b.amount_ars) || 0);
  if (amount_ars <= 0) {
    return NextResponse.json({ error: "El monto debe ser mayor a 0." }, { status: 400 });
  }
  const kind = PAYMENT_KINDS.includes(b.kind) ? b.kind : "otro";
  const method = PAYMENT_METHODS.includes(b.method) ? b.method : "transferencia";
  const paid_at = typeof b.paid_at === "string" && b.paid_at ? b.paid_at : undefined;

  const admin = getSupabaseAdmin();

  // La cuenta debe existir y nos da el nombre para la descripción del ingreso.
  const { data: account } = await admin
    .from("client_accounts")
    .select("id, name")
    .eq("id", accountId)
    .single();
  if (!account) return NextResponse.json({ error: "Cuenta no encontrada." }, { status: 404 });

  const { data: payment, error } = await admin
    .from("account_payments")
    .insert({
      account_id: accountId,
      kind,
      amount_ars,
      method,
      paid_at,
      reference: (b.reference ?? "").trim() || null,
      notes: (b.notes ?? "").trim() || null,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Reflejar el cobro en el libro de la empresa (ingreso).
  await admin.from("fin_entries").insert({
    direction: "ingreso",
    category: "cobro_cliente",
    description: `Cobro — ${account.name}`,
    amount_ars,
    iva_ars: 0,
    occurred_at: payment.paid_at,
    method,
    account_id: accountId,
    payment_id: payment.id,
  });

  return NextResponse.json({ ok: true, payment });
}

/** Borra un cobro (?paymentId=) y su asiento en el libro. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id: accountId } = await ctx.params;
  const paymentId = new URL(req.url).searchParams.get("paymentId");
  if (!paymentId) return NextResponse.json({ error: "Falta paymentId." }, { status: 400 });

  const admin = getSupabaseAdmin();
  // Primero el asiento espejo del libro, después el cobro.
  await admin.from("fin_entries").delete().eq("payment_id", paymentId);
  const { error } = await admin
    .from("account_payments")
    .delete()
    .eq("id", paymentId)
    .eq("account_id", accountId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
