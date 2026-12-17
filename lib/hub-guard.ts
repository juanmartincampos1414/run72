import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/** Usuario autenticado del Hub (cualquier sesión), o null. */
export async function hubUser() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/**
 * Espacio del Hub del usuario: si RUN lo invitó a un espacio de cliente (hub_members), ese espacio;
 * si no, su propio espacio (user_id = id del usuario, como hasta ahora).
 */
export async function hubSpace(userId: string): Promise<{ spaceId: string; member: boolean }> {
  const { data } = await getSupabaseAdmin()
    .from("hub_members")
    .select("space_id")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.space_id ? { spaceId: data.space_id as string, member: true } : { spaceId: userId, member: false };
}

/**
 * Para APIs del Hub: exige sesión Y espacio activo.
 * Devuelve { user, spaceId } o { response } (401 sin sesión, 403 si el espacio no está activo).
 * Todo dato del Hub se filtra por spaceId, nunca por un id enviado por el navegador.
 */
export async function requireActiveHub() {
  const user = await hubUser();
  if (!user) return { response: NextResponse.json({ error: "No autorizado." }, { status: 401 }) };
  const { spaceId } = await hubSpace(user.id);

  const { data } = await getSupabaseAdmin()
    .from("hub_profiles")
    .select("subscription_status")
    .eq("user_id", spaceId)
    .maybeSingle();

  if (!data || data.subscription_status !== "active") {
    return { response: NextResponse.json({ error: "Suscripción inactiva." }, { status: 403 }) };
  }
  return { user, spaceId };
}
