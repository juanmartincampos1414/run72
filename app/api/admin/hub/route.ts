import { NextResponse } from "next/server";
import { isAdminEmail, requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { BUCKET, extractPath } from "@/lib/storage";
import { logEvent } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** Empresas del Hub: en qué etapa está su proyecto, cuántas personas entran y cuánto hay guardado. */
export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const admin = getSupabaseAdmin();

  const [profiles, projects, members, documents, credentials] = await Promise.all([
    admin
      .from("hub_profiles")
      .select("user_id, company_name, email, subscription_status, created_at")
      .order("created_at", { ascending: false }),
    admin.from("hub_projects").select("space_id, stage").order("created_at", { ascending: true }),
    admin.from("hub_members").select("space_id"),
    admin.from("hub_documents").select("user_id"),
    admin.from("hub_credentials").select("user_id"),
  ]);
  const failed = [profiles, projects, members, documents, credentials].find((r) => r.error);
  if (failed?.error) return NextResponse.json({ error: failed.error.message }, { status: 500 });

  const count = (rows: Record<string, unknown>[] | null, key: string, id: string) =>
    (rows ?? []).filter((r) => r[key] === id).length;

  const companies = (profiles.data ?? [])
    // La cuenta de RUN no es una empresa: su perfil se crea solo al entrar a /hub.
    .filter((p) => !isAdminEmail(p.email))
    .map((p) => ({
      user_id: p.user_id,
      company_name: p.company_name,
      email: p.email,
      subscription_status: p.subscription_status,
      stage: (projects.data ?? []).find((x) => x.space_id === p.user_id)?.stage ?? null,
      members: count(members.data, "space_id", p.user_id),
      documents: count(documents.data, "user_id", p.user_id),
      credentials: count(credentials.data, "user_id", p.user_id),
    }));

  return NextResponse.json({ companies });
}

/** Activa o suspende la cuenta de una empresa. */
export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await req.json().catch(() => ({}));
  const userId = String(b.userId ?? "");
  const status = String(b.subscription_status ?? "");
  if (!userId || !["active", "suspended", "cancelled"].includes(status)) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  const { error } = await getSupabaseAdmin()
    .from("hub_profiles")
    .update({ subscription_status: status })
    .eq("user_id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logEvent(getSupabaseAdmin(), "hub_space_access", null, { space_id: userId, status, by: auth.user.email });
  return NextResponse.json({ ok: true });
}

/**
 * Borra el espacio de una empresa: proyecto, personas con acceso, documentos, accesos y checklist.
 * Exige el nombre (o email) escrito tal cual. No toca la cuenta de Finanzas (solo la desvincula)
 * ni las cuentas de login. Si se corta a mitad, se puede repetir: el perfil se borra al final.
 */
export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await req.json().catch(() => ({}));
  const userId = String(b.userId ?? "");
  const confirm = String(b.confirm ?? "").trim();
  if (!userId || !confirm) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

  const admin = getSupabaseAdmin();
  const { data: profile, error: pErr } = await admin
    .from("hub_profiles")
    .select("company_name, email")
    .eq("user_id", userId)
    .maybeSingle();
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
  if (!profile) return NextResponse.json({ error: "Empresa no encontrada." }, { status: 404 });
  const expected = String(profile.company_name || profile.email || "Sin nombre").trim();
  if (confirm !== expected) {
    return NextResponse.json({ error: "El nombre no coincide. No se borró nada." }, { status: 400 });
  }

  // Lo enviado a firmar o firmado es un registro: no se borra, y la empresa tampoco.
  const { data: acuerdos, error: acErr } = await admin.from("hub_agreements").select("id, status").eq("space_id", userId);
  if (acErr) return NextResponse.json({ error: acErr.message }, { status: 500 });
  if ((acuerdos ?? []).some((a) => a.status !== "borrador")) {
    return NextResponse.json({ error: "Esta empresa tiene acuerdos enviados o firmados y hay que conservarlos. Podés suspender su acceso. No se borró nada." }, { status: 409 });
  }
  for (const a of acuerdos ?? []) {
    const { data: r, error } = await admin.rpc("hub_agreement_delete", { p_id: a.id, p_space: userId });
    if (error || r !== "ok") return NextResponse.json({ error: "No se pudo borrar un acuerdo en borrador. No se borró la empresa." }, { status: 500 });
  }

  const { data: docs, error: dErr } = await admin.from("hub_documents").select("path").eq("user_id", userId);
  if (dErr) return NextResponse.json({ error: dErr.message }, { status: 500 });

  const paths = (docs ?? []).map((d) => extractPath(d.path)).filter((x): x is string => Boolean(x));
  if (paths.length > 0) {
    const { error } = await admin.storage.from(BUCKET).remove(paths);
    if (error) return NextResponse.json({ error: "No se pudieron borrar los archivos. No se borró la empresa." }, { status: 502 });
  }

  const { error: aErr } = await admin.from("client_accounts").update({ hub_user_id: null }).eq("hub_user_id", userId);
  if (aErr) return NextResponse.json({ error: aErr.message }, { status: 500 });
  for (const table of ["hub_documents", "hub_credentials", "hub_checklist"]) {
    const { error } = await admin.from(table).delete().eq("user_id", userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  // Proyecto, ítems y personas se borran en cascada con el perfil.
  const { error } = await admin.from("hub_profiles").delete().eq("user_id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logEvent(admin, "hub_space_deleted", null, { space_id: userId, company: expected, files: paths.length, by: auth.user.email });
  return NextResponse.json({ ok: true });
}
