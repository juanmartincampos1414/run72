import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Demo vinculada a un lead (tabla `lead_demos`). La ficha la muestra con toda la info
 * de negocio y un toggle para PRENDER/APAGAR la visibilidad para el cliente.
 * - GET  ?leadId=…  → la demo del lead (o null).
 * - PATCH {slug, enabled}  → prende/apaga la demo.
 */

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const params = new URL(req.url).searchParams;

  // ?all=1 → todas las demos (para la página /admin/demos), sin filtrar por lead.
  if (params.get("all")) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("lead_demos")
      .select("id, slug, title, tagline, url, enabled, info, updated_at")
      .order("updated_at", { ascending: false });
    if (error) return NextResponse.json({ error: "No pude listar las demos." }, { status: 500 });
    return NextResponse.json({ demos: data ?? [] });
  }

  const leadId = params.get("leadId")?.trim();
  if (!leadId) return NextResponse.json({ error: "Falta leadId." }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("lead_demos")
    .select("id, slug, title, tagline, url, enabled, info, updated_at")
    .eq("lead_id", leadId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return NextResponse.json({ error: "No pude leer la demo." }, { status: 500 });
  return NextResponse.json({ demo: data ?? null });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  let body: { slug?: string; id?: string; enabled?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido." }, { status: 400 });
  }
  if (typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "Falta enabled (boolean)." }, { status: 400 });
  }
  if (!body.slug && !body.id) {
    return NextResponse.json({ error: "Falta slug o id." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const q = supabase
    .from("lead_demos")
    .update({ enabled: body.enabled, updated_at: new Date().toISOString() });
  const { data, error } = await (body.id ? q.eq("id", body.id) : q.eq("slug", body.slug!))
    .select("id, slug, enabled")
    .maybeSingle();

  if (error || !data) return NextResponse.json({ error: "No pude actualizar la demo." }, { status: 500 });
  return NextResponse.json({ demo: data });
}
