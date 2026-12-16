import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { encrypt, vaultReady } from "@/lib/crypto";
import { logEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** Lista las credenciales de un cliente (sin secretos descifrados). */
export async function GET(_req: Request, ctx: { params: Promise<{ userId: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;

  const { data } = await getSupabaseAdmin()
    .from("hub_credentials")
    .select("id, service_name, username, email, url, password_enc, notes_enc, updated_at")
    .eq("user_id", userId)
    .order("service_name", { ascending: true });

  const items = (data ?? []).map((c) => ({
    id: c.id,
    service_name: c.service_name,
    username: c.username,
    email: c.email,
    url: c.url,
    updated_at: c.updated_at,
    hasPassword: Boolean(c.password_enc),
    hasNotes: Boolean(c.notes_enc),
  }));
  return NextResponse.json({ credentials: items, vaultReady: vaultReady() });
}

/** Crea una credencial para el cliente (cifra password y notas). */
export async function POST(req: Request, ctx: { params: Promise<{ userId: string }> }) {
  if (!vaultReady()) {
    return NextResponse.json({ error: "La bóveda no está configurada (falta HUB_VAULT_KEY)." }, { status: 503 });
  }
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;

  const b = await req.json().catch(() => ({}));
  if (!b.service_name?.trim()) {
    return NextResponse.json({ error: "El nombre del servicio es obligatorio." }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const { error } = await admin.from("hub_credentials").insert({
    user_id: userId,
    service_name: String(b.service_name).trim(),
    username: b.username?.trim() || null,
    email: b.email?.trim() || null,
    url: b.url?.trim() || null,
    password_enc: b.password ? encrypt(String(b.password)) : null,
    notes_enc: b.notes ? encrypt(String(b.notes)) : null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logEvent(admin, "admin_hub_credential_created", null, { user_id: userId, service: String(b.service_name).trim() });
  return NextResponse.json({ ok: true });
}

/** Actualiza una credencial del cliente (solo campos enviados). */
export async function PATCH(req: Request, ctx: { params: Promise<{ userId: string }> }) {
  if (!vaultReady()) {
    return NextResponse.json({ error: "La bóveda no está configurada (falta HUB_VAULT_KEY)." }, { status: 503 });
  }
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;

  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? "");
  if (!id) return NextResponse.json({ error: "Falta id." }, { status: 400 });

  const admin = getSupabaseAdmin();
  const { data: row } = await admin.from("hub_credentials").select("id, user_id").eq("id", id).maybeSingle();
  if (!row || row.user_id !== userId) return NextResponse.json({ error: "No encontrado." }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (b.service_name !== undefined) patch.service_name = String(b.service_name).trim();
  if (b.username !== undefined) patch.username = b.username?.trim() || null;
  if (b.email !== undefined) patch.email = b.email?.trim() || null;
  if (b.url !== undefined) patch.url = b.url?.trim() || null;
  if (b.password !== undefined) patch.password_enc = b.password ? encrypt(String(b.password)) : null;
  if (b.notes !== undefined) patch.notes_enc = b.notes ? encrypt(String(b.notes)) : null;
  if (Object.keys(patch).length === 0) return NextResponse.json({ ok: true });
  patch.updated_at = new Date().toISOString();

  const { error } = await admin.from("hub_credentials").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logEvent(admin, "admin_hub_credential_updated", null, { user_id: userId, id });
  return NextResponse.json({ ok: true });
}

/** Elimina una credencial del cliente. */
export async function DELETE(req: Request, ctx: { params: Promise<{ userId: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta id." }, { status: 400 });

  const admin = getSupabaseAdmin();
  const { data: row } = await admin.from("hub_credentials").select("id, user_id").eq("id", id).maybeSingle();
  if (!row || row.user_id !== userId) return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  await admin.from("hub_credentials").delete().eq("id", id);
  await logEvent(admin, "admin_hub_credential_deleted", null, { user_id: userId, id });
  return NextResponse.json({ ok: true });
}
