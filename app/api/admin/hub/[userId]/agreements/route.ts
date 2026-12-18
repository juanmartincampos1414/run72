import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { BUCKET } from "@/lib/storage";
import { logEvent } from "@/lib/audit";
import { abrirToken, acuerdosDe, guardarPdf, linkFirma, mailLink, nuevoToken, rpc, sha256 } from "@/lib/acuerdos";
import { armarAcuerdo, datosIniciales, faltantes, firmantesDe, normalizar, type Datos } from "@/lib/legal/acuerdo";
import { pdfAcuerdo } from "@/lib/legal/acuerdo-pdf";
import { txt } from "@/lib/hub-proyecto";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ userId: string }> };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const RESPUESTA: Record<string, [string, number]> = {
  no_existe: ["No encontramos ese acuerdo.", 404],
  cerrado: ["Ese acuerdo ya no se puede cambiar. Recargá la página para ver cómo quedó.", 409],
  desactualizado: ["El acuerdo se cambió en otra pestaña. Recargá la página para no pisar esos cambios.", 409],
};

/** Lo que ve RUN: datos, firmantes e historial. Los links personales se piden de a uno. */
async function lista(spaceId: string) {
  return (await acuerdosDe(getSupabaseAdmin(), spaceId)).map(({ a, firmantes, eventos }) => ({
    id: a.id, title: a.title, fields: a.fields, rev: a.rev, status: a.status, contenido: a.snapshot, sha: a.doc_sha256,
    sent_at: a.sent_at, signed_at: a.signed_at, void_reason: a.void_reason, created_at: a.created_at,
    firmantes: firmantes.map((f) => ({ id: f.id, party: f.party, name: f.name, email: f.email, opened_at: f.opened_at, signed_at: f.signed_at })),
    eventos: eventos.map((e) => ({ seq: e.seq, type: e.type, at: e.at, firmante: typeof e.detail.firmante === "string" ? e.detail.firmante : null })),
  }));
}

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ acuerdos: await lista((await ctx.params).userId) });
}

export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;
  const admin = getSupabaseAdmin();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(b.action ?? "");
  const id = typeof b.id === "string" && UUID.test(b.id) ? b.id : null;
  const actor = auth.user.email ?? "RUN";
  const fallo = (r: string) => {
    const [error, status] = RESPUESTA[r] ?? ["No se pudo hacer.", 500];
    return NextResponse.json({ error }, { status });
  };
  const listo = async (extra: Record<string, unknown> = {}) => {
    await logEvent(admin, `hub_agreement_${action}`, null, { space_id: userId, agreement_id: id ?? extra.id ?? null, by: actor });
    return NextResponse.json({ ...extra, acuerdos: await lista(userId) });
  };

  if (action === "create") {
    const { data: space } = await admin.from("hub_profiles").select("company_name").eq("user_id", userId).maybeSingle();
    if (!space) return NextResponse.json({ error: "Empresa no encontrada." }, { status: 404 });
    // Copia de uno existente (por ejemplo, para corregir uno anulado) o uno nuevo.
    let fields: Datos = datosIniciales(space.company_name);
    let title = "Acuerdo de desarrollo";
    if (id) {
      const { data: base } = await admin.from("hub_agreements").select("title, fields").eq("id", id).eq("space_id", userId).maybeSingle();
      if (!base) return fallo("no_existe");
      fields = normalizar(base.fields);
      title = base.title;
    }
    const nuevo = await rpc(admin, "hub_agreement_create", { p_space: userId, p_title: title, p_fields: fields, p_actor: actor });
    return listo({ id: nuevo });
  }
  if (!id) return NextResponse.json({ error: "Falta el acuerdo." }, { status: 400 });

  if (action === "save") {
    const title = txt(b.title, 120);
    if (!title) return NextResponse.json({ error: "Falta el nombre del acuerdo." }, { status: 400 });
    const r = await rpc(admin, "hub_agreement_save", { p_id: id, p_space: userId, p_rev: Number(b.rev) || 0, p_title: title, p_fields: normalizar(b.fields) });
    return r === "ok" ? listo() : fallo(r);
  }

  if (action === "delete") {
    const r = await rpc(admin, "hub_agreement_delete", { p_id: id, p_space: userId });
    return r === "ok" ? listo() : fallo(r);
  }

  if (action === "void") {
    const motivo = txt(b.reason, 300);
    if (!motivo) return NextResponse.json({ error: "Escribí el motivo." }, { status: 400 });
    const r = await rpc(admin, "hub_agreement_void", { p_id: id, p_space: userId, p_reason: motivo, p_actor: actor });
    return r === "ok" ? listo() : fallo(r);
  }

  if (action === "send") {
    const { data: a, error } = await admin.from("hub_agreements").select("fields, rev, status").eq("id", id).eq("space_id", userId).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!a) return fallo("no_existe");
    if (a.status !== "borrador") return fallo("cerrado");
    if (a.rev !== Number(b.rev)) return fallo("desactualizado");
    const datos = normalizar(a.fields);
    const falta = faltantes(datos);
    if (falta.length) return NextResponse.json({ error: `Todavía faltan datos: ${falta.map((f) => f.label).join(", ")}.` }, { status: 400 });

    const firmantes = [];
    for (const [sort, f] of firmantesDe(datos).entries()) {
      const t = nuevoToken();
      if (!t) return NextResponse.json({ error: "Falta configurar la clave de cifrado (HUB_VAULT_KEY)." }, { status: 503 });
      firmantes.push({ ...f, ...t, sort });
    }
    const fecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
    const contenido = armarAcuerdo(datos, fecha);
    const pdf = await pdfAcuerdo(contenido, id);
    const path = `acuerdos/${userId}/${id}/a-firmar-${crypto.randomUUID()}.pdf`;
    await guardarPdf(admin, path, pdf);
    const r = await rpc(admin, "hub_agreement_send", { p_id: id, p_space: userId, p_rev: a.rev, p_snapshot: contenido, p_path: path, p_sha: sha256(pdf), p_signers: firmantes, p_actor: actor });
    if (r !== "ok") {
      // Nadie llegó a ver este PDF: se descarta.
      const { error: rmErr } = await admin.storage.from(BUCKET).remove([path]);
      if (rmErr) console.error("[acuerdos] PDF sin usar:", path);
      return fallo(r);
    }
    return listo();
  }

  if (action === "link" || action === "mail") {
    const x = (await acuerdosDe(admin, userId)).find((y) => y.a.id === id);
    const f = x?.firmantes.find((y) => y.id === b.signer);
    if (!x || !f) return fallo("no_existe");
    if (x.a.status !== "enviado" || f.signed_at) return fallo("cerrado");
    const token = abrirToken(f.token_enc);
    if (!token) return NextResponse.json({ error: "No se pudo leer el link. Revisá la clave de cifrado (HUB_VAULT_KEY)." }, { status: 503 });
    const link = linkFirma(token);
    if (action === "link") return NextResponse.json({ link });
    if (!(await mailLink(f, x.a.title, link))) return NextResponse.json({ error: "No se pudo mandar el mail. Copiá el link y mandalo vos." }, { status: 502 });
    return listo();
  }
  return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
}
