import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireActiveHub } from "@/lib/hub-guard";
import { asegurarFinal, pdfVerificado, respuestaPdf } from "@/lib/acuerdos";

export const dynamic = "force-dynamic";

/** PDF de un acuerdo del propio espacio. Los borradores y los anulados no se muestran. */
export async function GET(req: Request) {
  const auth = await requireActiveHub();
  if ("response" in auth) return auth.response;
  const admin = getSupabaseAdmin();
  const { data: a, error } = await admin
    .from("hub_agreements")
    .select("id, status, doc_path, doc_sha256")
    .eq("id", new URL(req.url).searchParams.get("id") ?? "")
    .eq("space_id", auth.spaceId)
    .in("status", ["enviado", "firmado"])
    .maybeSingle();
  if (error || !a) return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  if (a.status === "firmado") return respuestaPdf((await asegurarFinal(admin, a.id)).bytes, "Acuerdo-firmado.pdf");
  return respuestaPdf(await pdfVerificado(admin, a.doc_path!, a.doc_sha256!), "Acuerdo-a-firmar.pdf");
}
