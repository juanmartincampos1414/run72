import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { fetchAdsData, metaAdsReady } from "@/lib/meta-ads";

export const dynamic = "force-dynamic";

/**
 * Datos de pauta de Meta por campaña.
 *   ?view=summary → sin thumbnails (rápido, para los KPIs de Leads/Finanzas)
 *   (default)     → completo, con preview del creativo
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
    });
  }

  const summary = new URL(req.url).searchParams.get("view") === "summary";
  const data = await fetchAdsData({ withThumbnails: !summary });
  return NextResponse.json(data);
}
