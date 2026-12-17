import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/audit";
import { ESTADO_KEYS, SECCION_KEYS, safeUrl, txt, type EstadoItem, type Seccion } from "@/lib/hub-proyecto";
import { loadProjects } from "@/lib/hub-proyecto-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ userId: string }> };

/** Proyectos del espacio, completos (vista RUN). */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;
  return NextResponse.json({ projects: await loadProjects(getSupabaseAdmin(), userId) });
}

/** Acciones de RUN sobre el estado del proyecto. Todo se verifica contra el espacio de la URL. */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;
  const admin = getSupabaseAdmin();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(b.action ?? "");

  const { data: space } = await admin.from("hub_profiles").select("user_id").eq("user_id", userId).maybeSingle();
  if (!space) return NextResponse.json({ error: "Espacio no encontrado." }, { status: 404 });

  // El proyecto (si la acción lo usa) tiene que ser de este espacio.
  async function ownProject(id: unknown) {
    if (typeof id !== "string") return null;
    const { data } = await admin.from("hub_projects").select("id").eq("id", id).eq("space_id", userId).maybeSingle();
    return data?.id as string | undefined;
  }
  async function ownItem(id: unknown) {
    if (typeof id !== "string") return null;
    const { data } = await admin.from("hub_project_items").select("id, project_id").eq("id", id).maybeSingle();
    if (!data || !(await ownProject(data.project_id))) return null;
    return data.id as string;
  }

  if (action === "create_project") {
    const name = txt(b.name, 120);
    if (!name) return NextResponse.json({ error: "Falta el nombre." }, { status: 400 });
    const { error } = await admin.from("hub_projects").insert({ space_id: userId, name, stage: 1 });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (action === "update_project") {
    const id = await ownProject(b.id);
    if (!id) return NextResponse.json({ error: "Proyecto no encontrado." }, { status: 404 });
    const stage = Number(b.stage);
    const patch: Record<string, unknown> = {
      name: txt(b.name, 120) ?? "Proyecto",
      headline: txt(b.headline, 200),
      summary: txt(b.summary, 2000),
      share_overview: b.share_overview === true,
    };
    if (Number.isInteger(stage) && stage >= 1 && stage <= 10) patch.stage = stage;
    const { error } = await admin.from("hub_projects").update(patch).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (action === "upsert_item") {
    const projectId = await ownProject(b.project_id);
    if (!projectId) return NextResponse.json({ error: "Proyecto no encontrado." }, { status: 404 });
    const section = String(b.section) as Seccion;
    const status = String(b.status ?? "pendiente") as EstadoItem;
    const title = txt(b.title, 200);
    if (!SECCION_KEYS.includes(section) || !ESTADO_KEYS.includes(status) || !title) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const row = {
      project_id: projectId,
      section,
      status,
      title,
      detail: txt(b.detail, 1000),
      owner: txt(b.owner, 80),
      when_label: txt(b.when_label, 60),
      url: safeUrl(b.url),
      shared: b.shared === true,
      sort: Number.isInteger(Number(b.sort)) ? Number(b.sort) : 0,
    };
    if (b.id) {
      const id = await ownItem(b.id);
      if (!id) return NextResponse.json({ error: "Ítem no encontrado." }, { status: 404 });
      const { error } = await admin.from("hub_project_items").update(row).eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
      const { error } = await admin.from("hub_project_items").insert(row);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
  } else if (action === "share_item") {
    const id = await ownItem(b.id);
    if (!id) return NextResponse.json({ error: "Ítem no encontrado." }, { status: 404 });
    const { error } = await admin.from("hub_project_items").update({ shared: b.shared === true }).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (action === "delete_item") {
    const id = await ownItem(b.id);
    if (!id) return NextResponse.json({ error: "Ítem no encontrado." }, { status: 404 });
    const { error } = await admin.from("hub_project_items").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  }

  await logEvent(admin, "hub_project_" + action, null, { space_id: userId, by: auth.user.email });
  return NextResponse.json({ projects: await loadProjects(admin, userId) });
}
