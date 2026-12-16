// Integración con la Marketing API de Meta (Facebook/Instagram Ads).
// Trae el gasto real ("invertido en pauta") de la cuenta publicitaria de RUN.
//
// Requiere dos env vars (en Vercel, prod):
//   META_AD_ACCOUNT_ID    = id de la cuenta publicitaria (con o sin prefijo act_)
//   META_ADS_ACCESS_TOKEN = token con permiso ads_read sobre esa cuenta
// Si faltan, metaAdsReady() = false y la UI muestra "configurar".

const GRAPH = process.env.WHATSAPP_GRAPH_URL || "https://graph.facebook.com/v23.0";

export function metaAdsReady(): boolean {
  return Boolean(process.env.META_ADS_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID);
}

function accountPath(): string {
  const id = (process.env.META_AD_ACCOUNT_ID || "").trim();
  return id.startsWith("act_") ? id : `act_${id}`;
}

export type AdSpend = {
  ready: boolean; // true si está configurada la integración
  spend: number; // gasto en la moneda de la cuenta (entero)
  currency: string | null;
  account: string | null; // nombre de la cuenta
  from: string | null;
  to: string | null;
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

async function accountInfo(): Promise<{ currency: string | null; name: string | null }> {
  try {
    const j = await graph(accountPath(), { fields: "currency,name" });
    return { currency: (j.currency as string) ?? null, name: (j.name as string) ?? null };
  } catch {
    return { currency: null, name: null };
  }
}

/**
 * Gasto de pauta. lifetime=true → histórico total; si no, rango from/to
 * (YYYY-MM-DD); si tampoco, el mes en curso.
 */
export async function fetchAdSpend(opts: { from?: string; to?: string; lifetime?: boolean } = {}): Promise<AdSpend> {
  const empty = { spend: 0, currency: null, account: null, from: opts.from ?? null, to: opts.to ?? null };
  if (!metaAdsReady()) return { ready: false, ...empty };
  try {
    const params: Record<string, string> = { fields: "spend", level: "account" };
    if (opts.lifetime) params.date_preset = "maximum";
    else if (opts.from && opts.to) params.time_range = JSON.stringify({ since: opts.from, until: opts.to });
    else params.date_preset = "this_month";

    const [ins, acc] = await Promise.all([graph(`${accountPath()}/insights`, params), accountInfo()]);
    const data = ins.data as Array<Record<string, unknown>> | undefined;
    const row = data && data[0] ? data[0] : null;
    const spend = row ? Math.round(Number(row.spend) || 0) : 0;
    return {
      ready: true,
      spend,
      currency: acc.currency,
      account: acc.name,
      from: (row?.date_start as string) ?? opts.from ?? null,
      to: (row?.date_stop as string) ?? opts.to ?? null,
    };
  } catch (e) {
    return { ready: true, ...empty, error: e instanceof Error ? e.message : "Error Meta API" };
  }
}
