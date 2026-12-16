import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { ENTRY_DIRECTIONS } from "@/lib/finanzas";

export const dynamic = "force-dynamic";

/** Lista asientos del libro. Filtros: ?from=YYYY-MM-DD&to=YYYY-MM-DD&direction= */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const sp = new URL(req.url).searchParams;

  let q = getSupabaseAdmin()
    .from("fin_entries")
    .select("*")
    .order("occurred_at", { ascending: false })
    .order("created_at", { ascending: false });

  const from = sp.get("from");
  const to = sp.get("to");
  const direction = sp.get("direction");
  if (from) q = q.gte("occurred_at", from);
  if (to) q = q.lte("occurred_at", to);
  if (direction && ENTRY_DIRECTIONS.includes(direction as never)) q = q.eq("direction", direction);

  const { data, error } = await q.limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ entries: data ?? [] });
}

/** Crea un ingreso o egreso manual. */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await req.json().catch(() => ({}));

  if (!ENTRY_DIRECTIONS.includes(b.direction)) {
    return NextResponse.json({ error: "Dirección inválida (ingreso|egreso)." }, { status: 400 });
  }
  const amount_ars = Math.round(Number(b.amount_ars) || 0);
  if (amount_ars <= 0) {
    return NextResponse.json({ error: "El monto debe ser mayor a 0." }, { status: 400 });
  }

  const { error } = await getSupabaseAdmin().from("fin_entries").insert({
    direction: b.direction,
    category: (b.category ?? "otros").trim() || "otros",
    description: (b.description ?? "").trim() || null,
    amount_ars,
    iva_ars: Math.round(Number(b.iva_ars) || 0),
    occurred_at: typeof b.occurred_at === "string" && b.occurred_at ? b.occurred_at : undefined,
    method: (b.method ?? "").trim() || null,
    account_id: b.account_id || null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Borra un asiento manual (?id=). No borra los que vienen de un cobro. */
export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Falta id." }, { status: 400 });
  const { error } = await getSupabaseAdmin()
    .from("fin_entries")
    .delete()
    .eq("id", id)
    .is("payment_id", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
