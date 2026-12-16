import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { fetchAdSpend, metaAdsReady } from "@/lib/meta-ads";

export const dynamic = "force-dynamic";

/**
 * Gasto real de pauta de Meta. Query:
 *   ?scope=lifetime   → histórico total
 *   ?from=YYYY-MM-DD&to=YYYY-MM-DD → rango
 *   (sin nada)        → mes en curso
 */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const url = new URL(req.url);
  const scope = url.searchParams.get("scope");
  const from = url.searchParams.get("from") || undefined;
  const to = url.searchParams.get("to") || undefined;

  if (!metaAdsReady()) {
    return NextResponse.json({ ready: false, spend: 0, currency: null, account: null, from: null, to: null });
  }
  const result = await fetchAdSpend(scope === "lifetime" ? { lifetime: true } : { from, to });
  return NextResponse.json(result);
}
