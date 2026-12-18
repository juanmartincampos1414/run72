import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { enforceRateLimit } from "@/lib/rate-limit";
import { acuerdoPorToken, asegurarFinal, pdfVerificado, respuestaPdf } from "@/lib/acuerdos";

export const dynamic = "force-dynamic";

/** El firmante descarga el acuerdo con su link personal: el que va a firmar o, si ya firmaron todos, el firmado. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const admin = getSupabaseAdmin();
  const limite = await enforceRateLimit({ req, supabase: admin, endpoint: "firma_pdf", limit: 40 });
  if (limite) return limite;
  const x = await acuerdoPorToken(admin, (await ctx.params).token);
  if (!x || x.a.status === "anulado") return NextResponse.json({ error: "Este link no es válido." }, { status: 404 });
  if (x.a.status === "firmado") return respuestaPdf((await asegurarFinal(admin, x.a.id)).bytes, "Acuerdo-firmado.pdf");
  return respuestaPdf(await pdfVerificado(admin, x.a.doc_path!, x.a.doc_sha256!), "Acuerdo-a-firmar.pdf");
}
