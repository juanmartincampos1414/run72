import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireActiveHub } from "@/lib/hub-guard";
import { abrirToken, acuerdosDe, linkFirma } from "@/lib/acuerdos";

export const dynamic = "force-dynamic";

/** Acuerdos que ve el cliente: los enviados a firmar y los firmados. Su link para firmar, solo si el email es el suyo. */
export async function GET() {
  const auth = await requireActiveHub();
  if ("response" in auth) return auth.response;
  const email = auth.user.email?.toLowerCase();
  const todos = await acuerdosDe(getSupabaseAdmin(), auth.spaceId);
  return NextResponse.json({
    acuerdos: todos
      .filter(({ a }) => a.status === "enviado" || a.status === "firmado")
      .map(({ a, firmantes }) => {
        const mio = a.status === "enviado" ? firmantes.find((f) => f.party === "cliente" && f.email === email && !f.signed_at) : undefined;
        const token = mio ? abrirToken(mio.token_enc) : null;
        return {
          id: a.id, title: a.title, status: a.status, sent_at: a.sent_at, signed_at: a.signed_at,
          firmantes: firmantes.map((f) => ({ name: f.name, signed_at: f.signed_at })),
          firmar: token ? linkFirma(token) : null,
        };
      }),
  });
}
