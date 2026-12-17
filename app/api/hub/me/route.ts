import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import { hubSpace, hubUser } from "@/lib/hub-guard";

export const dynamic = "force-dynamic";

/** Perfil del cliente del Hub (asegura que exista) + estado de suscripción. */
export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "No configurado." }, { status: 503 });
  const user = await hubUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const admin = getSupabaseAdmin();
  const { spaceId, member } = await hubSpace(user.id);
  if (!member) {
    const { error: upErr } = await admin
      .from("hub_profiles")
      .upsert(
        {
          user_id: user.id,
          email: user.email,
          company_name: (user.user_metadata?.company_name as string) ?? null,
        },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    if (upErr) return NextResponse.json({ error: "No se pudo preparar el perfil." }, { status: 500 });
  }

  const { data } = await admin
    .from("hub_profiles")
    .select("company_name, subscription_status")
    .eq("user_id", spaceId)
    .maybeSingle();

  // Para el menú: si hay un proyecto en curso y en qué etapa (solo si RUN comparte la etapa).
  const { data: proj } = await admin
    .from("hub_projects")
    .select("stage, share_overview")
    .eq("space_id", spaceId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({
    company_name: data?.company_name ?? null,
    subscription_status: data?.subscription_status ?? "suspended",
    project: proj ? { stage: proj.share_overview ? proj.stage : null } : null,
  });
}
