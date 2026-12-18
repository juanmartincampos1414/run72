import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { asegurarFinal, pdfVerificado, respuestaPdf } from "@/lib/acuerdos";
import { armarAcuerdo, normalizar } from "@/lib/legal/acuerdo";
import { pdfAcuerdo } from "@/lib/legal/acuerdo-pdf";

export const dynamic = "force-dynamic";

/** PDF de un acuerdo: vista previa del borrador, el que se firma o el firmado. */
export async function GET(req: Request, ctx: { params: Promise<{ userId: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { userId } = await ctx.params;
  const admin = getSupabaseAdmin();
  const { data: a, error } = await admin
    .from("hub_agreements")
    .select("id, status, fields, doc_path, doc_sha256")
    .eq("id", new URL(req.url).searchParams.get("id") ?? "")
    .eq("space_id", userId)
    .maybeSingle();
  if (error || !a) return NextResponse.json({ error: "No encontramos ese acuerdo." }, { status: 404 });
  if (a.status === "borrador") return respuestaPdf(await pdfAcuerdo(armarAcuerdo(normalizar(a.fields)), `${a.id} (borrador)`), "Borrador-de-acuerdo.pdf");
  if (a.status === "firmado") return respuestaPdf((await asegurarFinal(admin, a.id)).bytes, "Acuerdo-firmado.pdf");
  return respuestaPdf(await pdfVerificado(admin, a.doc_path!, a.doc_sha256!), "Acuerdo-a-firmar.pdf");
}
