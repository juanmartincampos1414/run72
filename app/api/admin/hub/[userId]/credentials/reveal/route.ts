import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { decrypt, vaultReady } from "@/lib/crypto";
import { logEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** Revela una credencial descifrada al admin (autenticado por requireAdmin) y lo audita. */
export async function POST(req: Request, ctx: { params: Promise<{ userId: string }> }) {
  if (!vaultReady()) return NextResponse.json({ error: "Bóveda no configurada." }, { status: 503 });
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;

  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? "");
  if (!id) return NextResponse.json({ error: "Falta id." }, { status: 400 });

  const admin = getSupabaseAdmin();
  const { data: row } = await admin
    .from("hub_credentials")
    .select("id, user_id, password_enc, notes_enc")
    .eq("id", id)
    .maybeSingle();
  if (!row || row.user_id !== userId) return NextResponse.json({ error: "No encontrado." }, { status: 404 });

  await logEvent(admin, "admin_hub_credential_viewed", null, { user_id: userId, id, by: auth.user.email });
  return NextResponse.json({ password: decrypt(row.password_enc), notes: decrypt(row.notes_enc) });
}
