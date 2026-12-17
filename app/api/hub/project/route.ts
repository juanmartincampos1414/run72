import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import { requireActiveHub } from "@/lib/hub-guard";
import { vistaCliente } from "@/lib/hub-proyecto";
import { loadProjects } from "@/lib/hub-proyecto-server";

export const dynamic = "force-dynamic";

/** Estado del proyecto que ve el cliente: solo lo que RUN marcó como compartido. */
export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "No configurado." }, { status: 503 });
  const auth = await requireActiveHub();
  if ("response" in auth) return auth.response;
  const projects = await loadProjects(getSupabaseAdmin(), auth.spaceId);
  return NextResponse.json({ projects: projects.map(vistaCliente) });
}
