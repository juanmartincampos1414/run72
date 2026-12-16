"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatARS } from "@/lib/pricing";

const card = "rounded-2xl border border-line bg-surface/40 p-5";

type Campaign = {
  id: string;
  name: string;
  status: string;
  spendLife: number;
  spendMonth: number;
  impressions: number;
  reach: number;
  clicks: number;
  cpm: number;
  results: number;
  thumbnail: string | null;
};
type AdsData = {
  ready: boolean;
  account: string | null;
  currency: string | null;
  totals: { life: number; month: number; impressions: number; reach: number; clicks: number };
  campaigns: Campaign[];
  error?: string;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: "Activa", cls: "text-emerald-400 border-emerald-400/30" },
  PAUSED: { label: "Pausada", cls: "text-amber-400 border-amber-400/30" },
  ARCHIVED: { label: "Archivada", cls: "text-faint border-line" },
  DELETED: { label: "Eliminada", cls: "text-faint border-line" },
};

export function AdsDashboard() {
  const [data, setData] = useState<AdsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/ads")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const cur = data?.currency;
  const fmt = (n: number) => (cur && cur !== "ARS" ? `${cur} ${n.toLocaleString("es-AR")}` : formatARS(n));
  const n = (v: number) => v.toLocaleString("es-AR");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Ads</h1>
          <p className="mt-1 text-sm text-muted">
            Pauta de Meta (Facebook/Instagram) — el único canal donde pautamos.
          </p>
        </div>
        {data?.account && <span className="text-sm text-faint">{data.account}{cur ? ` · ${cur}` : ""}</span>}
      </div>

      {loading && <p className="text-sm text-faint">Cargando datos de Meta…</p>}

      {!loading && !data?.ready && (
        <div className={card}>
          <p className="text-sm text-muted">
            Conectá la cuenta publicitaria de Meta para ver las campañas acá.
          </p>
          <p className="mt-2 text-xs text-faint">
            Falta <code>META_AD_ACCOUNT_ID</code> y <code>META_ADS_ACCESS_TOKEN</code> (token con permiso{" "}
            <code>ads_read</code>) en Vercel.
          </p>
        </div>
      )}

      {!loading && data?.ready && data.error && (
        <div className={card}>
          <p className="text-sm text-rose-400">Error de Meta API: {data.error}</p>
          <p className="mt-2 text-xs text-faint">Suele ser el token sin permiso ads_read, vencido, o de otra cuenta.</p>
        </div>
      )}

      {data?.ready && !data.error && (
        <>
          {/* KPIs */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi label="Gastado — total" value={fmt(data.totals.life)} tone="neg" />
            <Kpi label="Gastado — este mes" value={fmt(data.totals.month)} tone="neg" />
            <Kpi label="Alcance" value={n(data.totals.reach)} />
            <Kpi label="Impresiones" value={n(data.totals.impressions)} />
            <Kpi label="Clics" value={n(data.totals.clicks)} />
          </div>

          {/* Campañas */}
          <section>
            <h2 className="font-display text-lg font-semibold">Campañas</h2>
            {data.campaigns.length === 0 && (
              <p className="mt-2 text-sm text-faint">Sin campañas con datos.</p>
            )}
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              {data.campaigns.map((c) => {
                const st = STATUS[c.status] ?? { label: c.status || "—", cls: "text-faint border-line" };
                return (
                  <div key={c.id} className={`${card} flex gap-4`}>
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-line bg-surface">
                      {c.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.thumbnail} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-faint">sin img</div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-medium" title={c.name}>{c.name}</p>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${st.cls}`}>{st.label}</span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
                        <Stat label="Gastado" value={fmt(c.spendLife)} strong />
                        <Stat label="Este mes" value={fmt(c.spendMonth)} />
                        <Stat label="Resultados" value={n(c.results)} />
                        <Stat label="Alcance" value={n(c.reach)} />
                        <Stat label="Impresiones" value={n(c.impressions)} />
                        <Stat label="CPM" value={fmt(c.cpm)} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "neg" }) {
  return (
    <div className={card}>
      <p className="text-xs text-faint">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "neg" ? "text-rose-400" : ""}`}>{value}</p>
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-faint">{label}</p>
      <p className={`tabular-nums ${strong ? "font-semibold text-fg" : "text-muted"}`}>{value}</p>
    </div>
  );
}
