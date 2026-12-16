// Integración con la Marketing API de Meta (Facebook/Instagram Ads).
// Trae el gasto real de pauta de la cuenta publicitaria de RUN, POR CAMPAÑA
// (así el total coincide con el Administrador de anuncios: suma de campañas
// visibles, sin el gasto de campañas viejas/eliminadas que infla el total de cuenta).
//
// Requiere en Vercel (prod):
//   META_AD_ACCOUNT_ID    = id de la cuenta (con o sin prefijo act_)
//   META_ADS_ACCESS_TOKEN = token con permiso ads_read sobre esa cuenta

const GRAPH = process.env.WHATSAPP_GRAPH_URL || "https://graph.facebook.com/v23.0";

export function metaAdsReady(): boolean {
  return Boolean(process.env.META_ADS_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID);
}

function accountPath(): string {
  const id = (process.env.META_AD_ACCOUNT_ID || "").trim();
  return id.startsWith("act_") ? id : `act_${id}`;
}

export type Campaign = {
  id: string;
  name: string;
  status: string; // ACTIVE | PAUSED | ...
  spendLife: number;
  spendMonth: number;
  impressions: number;
  reach: number;
  clicks: number;
  cpm: number;
  results: number; // mejor resultado disponible (conversiones/leads/clics)
  thumbnail: string | null;
};

export type AdsData = {
  ready: boolean;
  account: string | null;
  currency: string | null;
  totals: { life: number; month: number; impressions: number; reach: number; clicks: number };
  campaigns: Campaign[];
  monthly: { month: string; spend: number }[]; // gasto por mes (campañas visibles), YYYY-MM
  error?: string;
};

async function graph(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const token = process.env.META_ADS_ACCESS_TOKEN!;
  const qs = new URLSearchParams({ ...params, access_token: token }).toString();
  const r = await fetch(`${GRAPH}/${path}?${qs}`, { cache: "no-store" });
  const j = (await r.json()) as Record<string, unknown>;
  const err = j.error as { message?: string } | undefined;
  if (!r.ok || err) throw new Error(err?.message || `Meta API ${r.status}`);
  return j;
}

const num = (v: unknown) => Math.round(Number(v) || 0);

/** Suma de "actions" relevantes (lead, purchase, messaging, link_click) como resultado. */
function resultsFromActions(actions: unknown): number {
  if (!Array.isArray(actions)) return 0;
  const priority = ["onsite_conversion.lead_grouped", "lead", "offsite_conversion.fb_pixel_lead",
    "onsite_conversion.messaging_conversation_started_7d", "purchase", "link_click"];
  for (const type of priority) {
    const hit = actions.find((a) => (a as { action_type?: string }).action_type === type);
    if (hit) return num((hit as { value?: unknown }).value);
  }
  return 0;
}

async function accountInfo(): Promise<{ currency: string | null; name: string | null }> {
  try {
    const j = await graph(accountPath(), { fields: "currency,name" });
    return { currency: (j.currency as string) ?? null, name: (j.name as string) ?? null };
  } catch {
    return { currency: null, name: null };
  }
}

/**
 * Datos de pauta por campaña. withThumbnails trae el creativo (más lento).
 */
export async function fetchAdsData(opts: { withThumbnails?: boolean } = {}): Promise<AdsData> {
  const empty: AdsData = {
    ready: metaAdsReady(),
    account: null,
    currency: null,
    totals: { life: 0, month: 0, impressions: 0, reach: 0, clicks: 0 },
    campaigns: [],
    monthly: [],
  };
  if (!metaAdsReady()) return { ...empty, ready: false };

  try {
    const [acc, campsRes, lifeRes, monthRes, trendRes] = await Promise.all([
      accountInfo(),
      graph(`${accountPath()}/campaigns`, { fields: "id,name,status", limit: "200" }),
      graph(`${accountPath()}/insights`, {
        level: "campaign",
        date_preset: "maximum",
        fields: "campaign_id,spend,impressions,reach,clicks,cpm,actions",
        limit: "500",
      }),
      graph(`${accountPath()}/insights`, {
        level: "campaign",
        date_preset: "this_month",
        fields: "campaign_id,spend",
        limit: "500",
      }),
      graph(`${accountPath()}/insights`, {
        level: "campaign",
        date_preset: "maximum",
        time_increment: "monthly",
        fields: "campaign_id,spend",
        limit: "1000",
      }),
    ]);

    const lifeRows = (lifeRes.data as Array<Record<string, unknown>>) ?? [];
    const monthRows = (monthRes.data as Array<Record<string, unknown>>) ?? [];
    const lifeBy = new Map(lifeRows.map((r) => [String(r.campaign_id), r]));
    const monthBy = new Map(monthRows.map((r) => [String(r.campaign_id), num(r.spend)]));

    // Thumbnails del creativo (opcional).
    const thumbBy = new Map<string, string>();
    if (opts.withThumbnails) {
      try {
        const adsRes = await graph(`${accountPath()}/ads`, {
          fields: "campaign_id,creative{thumbnail_url}",
          limit: "500",
        });
        for (const a of (adsRes.data as Array<Record<string, unknown>>) ?? []) {
          const cid = String(a.campaign_id);
          const cr = a.creative as { thumbnail_url?: string } | undefined;
          if (cid && cr?.thumbnail_url && !thumbBy.has(cid)) thumbBy.set(cid, cr.thumbnail_url);
        }
      } catch {
        /* sin thumbnails si falla */
      }
    }

    const list = (campsRes.data as Array<Record<string, unknown>>) ?? [];
    const campaigns: Campaign[] = list.map((c) => {
      const id = String(c.id);
      const ins = lifeBy.get(id);
      return {
        id,
        name: String(c.name ?? "—"),
        status: String(c.status ?? ""),
        spendLife: ins ? num(ins.spend) : 0,
        spendMonth: monthBy.get(id) ?? 0,
        impressions: ins ? num(ins.impressions) : 0,
        reach: ins ? num(ins.reach) : 0,
        clicks: ins ? num(ins.clicks) : 0,
        cpm: ins ? Math.round((Number(ins.cpm) || 0) * 100) / 100 : 0,
        results: ins ? resultsFromActions(ins.actions) : 0,
        thumbnail: thumbBy.get(id) ?? null,
      };
    });
    campaigns.sort((a, b) => b.spendLife - a.spendLife);

    const totals = campaigns.reduce(
      (t, c) => ({
        life: t.life + c.spendLife,
        month: t.month + c.spendMonth,
        impressions: t.impressions + c.impressions,
        reach: t.reach + c.reach,
        clicks: t.clicks + c.clicks,
      }),
      { life: 0, month: 0, impressions: 0, reach: 0, clicks: 0 },
    );

    // Tendencia mes a mes: gasto por mes, sólo de las campañas visibles.
    const visibleIds = new Set(campaigns.map((c) => c.id));
    const byMonth = new Map<string, number>();
    for (const r of (trendRes.data as Array<Record<string, unknown>>) ?? []) {
      if (!visibleIds.has(String(r.campaign_id))) continue;
      const ds = String(r.date_start ?? "");
      const month = ds.slice(0, 7); // YYYY-MM
      if (!month) continue;
      byMonth.set(month, (byMonth.get(month) ?? 0) + num(r.spend));
    }
    const monthly = Array.from(byMonth.entries())
      .map(([month, spend]) => ({ month, spend }))
      .sort((a, b) => a.month.localeCompare(b.month));

    return { ready: true, account: acc.name, currency: acc.currency, totals, campaigns, monthly };
  } catch (e) {
    return { ...empty, ready: true, error: e instanceof Error ? e.message : "Error Meta API" };
  }
}
