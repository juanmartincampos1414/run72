import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Crea (o reutiliza) un espacio de Business Hub para la cuenta y lo vincula.
 * Interno: la cuenta queda 'suspended' (sin login del cliente) hasta activarla.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const admin = getSupabaseAdmin();

  const { data: account } = await admin
    .from("client_accounts")
    .select("id, name, contact, hub_user_id")
    .eq("id", id)
    .single();
  if (!account) return NextResponse.json({ error: "Cuenta no encontrada." }, { status: 404 });
  if (account.hub_user_id) return NextResponse.json({ ok: true, userId: account.hub_user_id });

  const userId = crypto.randomUUID();
  const { error: pErr } = await admin.from("hub_profiles").insert({
    user_id: userId,
    company_name: account.name,
    email: null,
    subscription_status: "suspended",
  });
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });

  const { error: aErr } = await admin
    .from("client_accounts")
    .update({ hub_user_id: userId, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (aErr) return NextResponse.json({ error: aErr.message }, { status: 500 });

  return NextResponse.json({ ok: true, userId });
}
