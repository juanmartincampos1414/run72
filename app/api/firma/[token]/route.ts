import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { acuerdoPorToken, asegurarFinal, firmaDibujada, huellaCodigo, mailCodigo, mailFirmado, nuevoCodigo, rpc, sha256 } from "@/lib/acuerdos";
import { CONFORMIDAD, soloNumeros } from "@/lib/legal/acuerdo";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ token: string }> };

/*
 * Firma de un acuerdo. No hay sesión: el permiso es el link personal (256 bits) y, para firmar,
 * además el código que llega al email y el número de documento. Las reglas las aplica la base.
 */
const NO = NextResponse.json({ error: "Este link no es válido. Pedile a RUN uno nuevo." }, { status: 404 });
const MENSAJE: Record<string, [string, number]> = {
  no_existe: ["Este link no es válido. Pedile a RUN uno nuevo.", 404],
  cerrado: ["Este acuerdo ya no está disponible para firmar.", 409],
  ya_firmo: ["Ya firmaste este acuerdo.", 409],
  otro_documento: ["El acuerdo cambió. Recargá la página y leelo de nuevo.", 409],
  esperar: ["Te acabamos de mandar un código. Esperá un minuto para pedir otro.", 429],
  demasiados: ["Pediste muchos códigos hoy. Probá mañana o escribinos a hola@run72.app.", 429],
  codigo_vencido: ["El código venció o se usó demasiadas veces. Pedí uno nuevo.", 400],
  codigo_incorrecto: ["El código no es correcto. Revisá el último mail que te llegó.", 400],
  documento_no_coincide: ["Ese número no coincide con el que figura en el acuerdo.", 400],
};
const fallo = (r: string) => {
  const [error, status] = MENSAJE[r] ?? ["No se pudo completar.", 500];
  return NextResponse.json({ error, motivo: r }, { status });
};
const tapar = (email: string) => email.replace(/^(.{1,2})[^@]*/, "$1•••");

export async function GET(req: Request, ctx: Ctx) {
  const admin = getSupabaseAdmin();
  const limite = await enforceRateLimit({ req, supabase: admin, endpoint: "firma_ver", limit: 120 });
  if (limite) return limite;
  const x = await acuerdoPorToken(admin, (await ctx.params).token);
  if (!x) return NO.clone();
  return NextResponse.json(
    {
      titulo: x.a.title, estado: x.a.status, contenido: x.a.snapshot, sha: x.a.doc_sha256, conformidad: CONFORMIDAD,
      yo: { nombre: x.yo.name, email: tapar(x.yo.email), firmado: x.yo.signed_at, documento: x.yo.doc.length === 11 ? "CUIT" : "DNI" },
      firmantes: x.firmantes.map((f) => ({ nombre: f.name, parte: f.party, firmado: f.signed_at, yo: f.id === x.yo.id })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request, ctx: Ctx) {
  const admin = getSupabaseAdmin();
  const limite = await enforceRateLimit({ req, supabase: admin, endpoint: "firma_accion", limit: 60 });
  if (limite) return limite;
  const { token } = await ctx.params;
  const x = await acuerdoPorToken(admin, token);
  if (!x) return NO.clone();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const ip = clientIp(req).slice(0, 60);
  const ua = (req.headers.get("user-agent") ?? "").slice(0, 300);

  if (b.action === "abrir") {
    const { error } = await admin.rpc("hub_signature_opened", { p_token_hash: sha256(token), p_ip: ip, p_ua: ua });
    if (error) return NextResponse.json({ error: "No se pudo registrar." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (b.action === "codigo") {
    if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "Ahora no podemos mandar el código. Escribinos a hola@run72.app." }, { status: 503 });
    const codigo = nuevoCodigo();
    const r = await rpc(admin, "hub_signature_code", { p_token_hash: sha256(token), p_code_hash: huellaCodigo(token, codigo) });
    if (r !== "ok") return fallo(r);
    if (!(await mailCodigo(x.yo, codigo, x.a.title))) {
      return NextResponse.json({ error: "No pudimos mandar el código. Probá de nuevo en un minuto." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  }

  if (b.action === "firmar") {
    if (b.acepto !== true) return NextResponse.json({ error: "Para firmar tenés que marcar que estás de acuerdo." }, { status: 400 });
    const codigo = soloNumeros(String(b.codigo ?? ""));
    const doc = soloNumeros(String(b.documento ?? ""));
    if (codigo.length !== 6) return NextResponse.json({ error: "El código tiene 6 números." }, { status: 400 });
    const firma = await firmaDibujada(b.firma);
    if (!firma.ok) return NextResponse.json({ error: "No pudimos leer el dibujo de la firma. Borralo y probá de nuevo." }, { status: 400 });
    const r = await rpc(admin, "hub_signature_sign", {
      p_token_hash: sha256(token), p_code_hash: huellaCodigo(token, codigo), p_doc: doc, p_sha: String(b.sha ?? ""),
      p_signature: firma.png, p_consent: CONFORMIDAD, p_ip: ip, p_ua: ua,
    });
    if (r !== "ok" && r !== "completo") return fallo(r);
    if (r === "completo") {
      // La firma ya quedó registrada: si falla el armado o un mail, no se pierde nada y se completa al descargar.
      try {
        const { bytes, nuevo } = await asegurarFinal(admin, x.a.id);
        if (nuevo) {
          const enviados = await Promise.all(x.firmantes.map((f) => mailFirmado(f, x.a.title, bytes, sha256(bytes))));
          if (enviados.includes(false)) console.error("[acuerdos] no salió algún mail con el ejemplar firmado", x.a.id);
        }
      } catch (e) {
        console.error("[acuerdos] quedó pendiente el PDF final", x.a.id, e instanceof Error ? e.message : "");
      }
    }
    return NextResponse.json({ ok: true, completo: r === "completo" });
  }
  return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
}
