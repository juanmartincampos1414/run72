import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ userId: string }> };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function state(userId: string) {
  const admin = getSupabaseAdmin();
  const [{ data: members }, { data: profile }] = await Promise.all([
    admin.from("hub_members").select("user_id, email, created_at").eq("space_id", userId).order("created_at"),
    admin.from("hub_profiles").select("subscription_status").eq("user_id", userId).maybeSingle(),
  ]);
  return { members: members ?? [], status: profile?.subscription_status ?? null };
}

/** Personas del cliente con acceso a este espacio + estado del acceso. */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json(await state((await ctx.params).userId));
}

/**
 * Da acceso a una persona del cliente: le manda la invitación de Supabase Auth (elige su contraseña)
 * y la asocia a este espacio. Si ya tenía cuenta, solo la asocia.
 */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;
  const admin = getSupabaseAdmin();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (b.action === "set_access") {
    const status = b.active === true ? "active" : "suspended";
    const { error } = await admin.from("hub_profiles").update({ subscription_status: status }).eq("user_id", userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logEvent(admin, "hub_space_access", null, { space_id: userId, status, by: auth.user.email });
    return NextResponse.json(await state(userId));
  }

  const email = String(b.email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Email inválido." }, { status: 400 });
  const { data: space } = await admin.from("hub_profiles").select("user_id").eq("user_id", userId).maybeSingle();
  if (!space) return NextResponse.json({ error: "Espacio no encontrado." }, { status: 404 });

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.run72.app").replace(/\/$/, "");
  let invitedId: string | null = null;
  const inv = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${site}/hub/login?invitado=1` });
  if (inv.data?.user) invitedId = inv.data.user.id;
  else {
    // Ya registrado: buscarlo (pocas cuentas; se recorre por páginas).
    for (let page = 1; page <= 20 && !invitedId; page++) {
      const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      const found = data?.users.find((u) => u.email?.toLowerCase() === email);
      if (found) invitedId = found.id;
      if (!data || data.users.length < 200) break;
    }
  }
  if (!invitedId) return NextResponse.json({ error: inv.error?.message ?? "No se pudo invitar." }, { status: 502 });
  if (invitedId === userId) return NextResponse.json({ error: "Ese usuario es el propio espacio." }, { status: 400 });

  const { data: other } = await admin.from("hub_members").select("space_id").eq("user_id", invitedId).maybeSingle();
  if (other && other.space_id !== userId) {
    return NextResponse.json({ error: "Esa persona ya tiene acceso a otro cliente." }, { status: 409 });
  }
  const { error } = await admin
    .from("hub_members")
    .upsert({ user_id: invitedId, space_id: userId, email, invited_by: auth.user.email }, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logEvent(admin, "hub_member_invited", null, { space_id: userId, email, by: auth.user.email });
  return NextResponse.json({ ...(await state(userId)), invited: Boolean(inv.data?.user) });
}

/** Quita el acceso de una persona a este espacio (no borra su cuenta). */
export async function DELETE(req: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;
  const member = new URL(req.url).searchParams.get("member");
  if (!member) return NextResponse.json({ error: "Falta el miembro." }, { status: 400 });
  const admin = getSupabaseAdmin();
  const { error } = await admin.from("hub_members").delete().eq("user_id", member).eq("space_id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logEvent(admin, "hub_member_removed", null, { space_id: userId, member, by: auth.user.email });
  return NextResponse.json(await state(userId));
}
