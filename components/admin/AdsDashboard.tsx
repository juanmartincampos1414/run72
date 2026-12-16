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
type TrendRow = { month: string; spend: number; leads: number; cpl: number | null };
type AdsData = {
  ready: boolean;
  account: string | null;
  currency: string | null;
  totals: { life: number; month: number; impressions: number; reach: number; clicks: number };
  campaigns: Campaign[];
  analysis?: { cplOverall: number | null; totalLeads: number; trend: TrendRow[] };
  error?: string;
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function monthLabel(m: string): string {
  const [y, mm] = m.split("-");
  const i = Number(mm) - 1;
  return `${MESES[i] ?? mm} ${y?.slice(2) ?? ""}`;
}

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

          {/* Análisis */}
          {data.analysis && (
            <section>
              <h2 className="font-display text-lg font-semibold">Análisis</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Kpi
                  label="Costo por lead"
                  value={data.analysis.cplOverall != null ? fmt(data.analysis.cplOverall) : "—"}
                />
                <Kpi label="Leads de pauta (total)" value={n(data.analysis.totalLeads)} />
                <div className={`${card} flex flex-col justify-center`}>
                  <p className="text-xs text-faint">Gasto / leads de pauta en el CRM</p>
                  <p className="mt-1 text-xs text-muted">
                    Leads que entran por el formulario de la pauta (Centralize).
                  </p>
                </div>
              </div>

              {/* Tendencia mes a mes */}
              <div className={`mt-3 ${card}`}>
                <p className="mb-3 text-xs text-faint">Tendencia mes a mes</p>
                <TrendTable rows={data.analysis.trend} fmt={fmt} n={n} />
              </div>
            </section>
          )}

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

function TrendTable({
  rows,
  fmt,
  n,
}: {
  rows: TrendRow[];
  fmt: (v: number) => string;
  n: (v: number) => string;
}) {
  if (rows.length === 0) return <p className="text-sm text-faint">Sin datos de meses todavía.</p>;
  const max = Math.max(...rows.map((r) => r.spend), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-faint">
          <tr>
            <th className="py-1 pr-4 font-medium">Mes</th>
            <th className="py-1 pr-4 font-medium">Gastado</th>
            <th className="py-1 pr-4 text-right font-medium">Leads</th>
            <th className="py-1 text-right font-medium">Costo / lead</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month} className="border-t border-line/60">
              <td className="whitespace-nowrap py-2 pr-4 text-muted">{monthLabel(r.month)}</td>
              <td className="py-2 pr-4">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-28 shrink-0 overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full bg-rose-400/70" style={{ width: `${(r.spend / max) * 100}%` }} />
                  </div>
                  <span className="tabular-nums text-fg">{fmt(r.spend)}</span>
                </div>
              </td>
              <td className="py-2 pr-4 text-right tabular-nums text-muted">{n(r.leads)}</td>
              <td className="py-2 text-right tabular-nums">{r.cpl != null ? fmt(r.cpl) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
