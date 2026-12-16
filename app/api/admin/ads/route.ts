import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { fetchAdsData, metaAdsReady } from "@/lib/meta-ads";

export const dynamic = "force-dynamic";

type TrendRow = { month: string; spend: number; leads: number; cpl: number | null };

/**
 * Datos de pauta de Meta por campaña + análisis (CPL y tendencia mes a mes).
 *   ?view=summary → sin thumbnails ni análisis (rápido, para KPIs)
 *   (default)     → completo: campañas con preview + análisis
 */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  if (!metaAdsReady()) {
    return NextResponse.json({
      ready: false,
      account: null,
      currency: null,
      totals: { life: 0, month: 0, impressions: 0, reach: 0, clicks: 0 },
      campaigns: [],
      monthly: [],
    });
  }

  const summary = new URL(req.url).searchParams.get("view") === "summary";
  const data = await fetchAdsData({ withThumbnails: !summary });

  if (summary || data.error) return NextResponse.json(data);

  // Análisis: costo por lead usando los leads REALES de pauta del CRM.
  const { data: rows } = await getSupabaseAdmin()
    .from("leads")
    .select("created_at")
    .eq("source_type", "pauta");

  const leadsByMonth = new Map<string, number>();
  let totalLeads = 0;
  for (const r of rows ?? []) {
    const m = String((r as { created_at?: string }).created_at ?? "").slice(0, 7);
    if (!m) continue;
    leadsByMonth.set(m, (leadsByMonth.get(m) ?? 0) + 1);
    totalLeads += 1;
  }

  // Tendencia: unir meses con gasto y/o leads (últimos 12).
  const months = new Set<string>([...data.monthly.map((x) => x.month), ...leadsByMonth.keys()]);
  const spendByMonth = new Map(data.monthly.map((x) => [x.month, x.spend]));
  const trend: TrendRow[] = Array.from(months)
    .sort((a, b) => a.localeCompare(b))
    .slice(-12)
    .map((month) => {
      const spend = spendByMonth.get(month) ?? 0;
      const leads = leadsByMonth.get(month) ?? 0;
      return { month, spend, leads, cpl: leads > 0 ? Math.round(spend / leads) : null };
    });

  const cplOverall = totalLeads > 0 ? Math.round(data.totals.life / totalLeads) : null;

  return NextResponse.json({ ...data, analysis: { cplOverall, totalLeads, trend } });
}
