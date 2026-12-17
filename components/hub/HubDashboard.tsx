"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, CreditCard, Download, Landmark, Megaphone, MonitorSmartphone, Palette, Receipt, Scale, ShieldCheck, TrendingUp, type LucideIcon } from "lucide-react";
import { HubShell } from "./HubShell";
import { HUB_AREAS, STATUS_ORDER, STATUS_LABEL, LEVEL_META, areaProgress, overallScore, levelOf, type HubStatus, type Level } from "@/lib/hub";

const AREA_ICON: Record<string, LucideIcon> = {
  marca: Palette, legal: Scale, societaria: Landmark, fiscal: Receipt, cobros: CreditCard,
  marketing: Megaphone, ventas: TrendingUp, tecnologica: MonitorSmartphone, seguridad: ShieldCheck,
};
const LEVEL_DOT: Record<Level, string> = { green: "bg-emerald-300", yellow: "bg-amber-200", red: "bg-rose-300" };
const LEVEL_BAR: Record<Level, string> = { green: "bg-emerald-300/80", yellow: "bg-amber-200/80", red: "bg-rose-300/80" };

/** Chequeo de salud del negocio (va dentro de HubShell). */
export function SaludContenido() {
  const [statuses, setStatuses] = useState<Record<string, HubStatus>>({});
  const [openArea, setOpenArea] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/hub/checklist")
      .then((r) => (r.ok ? r.json() : { statuses: {} }))
      .then((d) => setStatuses(d.statuses ?? {}))
      .catch(() => {});
  }, []);

  const score = useMemo(() => overallScore(statuses), [statuses]);
  const level = levelOf(score);

  function setItem(itemKey: string, status: HubStatus) {
    setStatuses((s) => ({ ...s, [itemKey]: status }));
    fetch("/api/hub/checklist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemKey, status }),
    }).catch(() => {});
  }

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="font-display text-[28px] font-medium tracking-tight md:text-[36px]">Salud del negocio</h1>
        <p className="mt-2 max-w-2xl text-[15px] text-muted">Lo básico de tu marca, lo legal, los cobros y la seguridad, en un solo lugar. Revisalo una vez por semana.</p>
      </header>

      <section className="grid gap-6 rounded-2xl border border-line bg-surface p-5 md:grid-cols-[auto_1fr] md:items-center md:gap-10 md:p-8">
        <div>
          <p className="text-sm text-muted">Estado general</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-6xl font-medium tabular-nums">{score}</span>
            <span className="text-lg text-faint">/100</span>
          </p>
          <p className="mt-2 flex items-center gap-2 text-sm"><span className={`size-2 rounded-full ${LEVEL_DOT[level]}`} />{LEVEL_META[level].label}</p>
        </div>
        <div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-line-strong">
            <div className={`h-full rounded-full transition-[width] duration-500 ${LEVEL_BAR[level]}`} style={{ width: `${score}%` }} />
          </div>
          <a href="/api/hub/export/checklist" className="mt-4 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg">
            <Download size={16} strokeWidth={1.5} /> Exportar el checklist
          </a>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {HUB_AREAS.map((a) => {
          const p = areaProgress(a, statuses);
          const open = openArea === a.key;
          const Icon = AREA_ICON[a.key] ?? ShieldCheck;
          return (
            <div key={a.key} className={`rounded-xl border bg-surface transition-colors ${open ? "border-line-strong sm:col-span-2 lg:col-span-3" : "border-line hover:border-line-strong"}`}>
              <button type="button" onClick={() => setOpenArea(open ? null : a.key)} aria-expanded={open} className="flex w-full items-center gap-4 p-5 text-left">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted ring-1 ring-line">
                  <Icon size={18} strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-medium">{a.label}</span>
                    <span className="text-sm tabular-nums text-muted">{p.pct}%</span>
                  </span>
                  <span className="mt-2 block h-1 w-full overflow-hidden rounded-full bg-line-strong">
                    <span className={`block h-full rounded-full ${LEVEL_BAR[p.level]}`} style={{ width: `${p.pct}%` }} />
                  </span>
                  <span className="mt-2 block text-xs text-faint">
                    {p.done} de {p.applicable} listos{p.pendientes > 0 ? ` · ${p.pendientes} pendientes` : ""}
                  </span>
                </span>
                <ChevronDown size={16} strokeWidth={1.5} className={`shrink-0 text-faint transition-transform ${open ? "rotate-180" : ""}`} />
              </button>
              {open && (
                <div className="grid gap-2 border-t border-line p-5 sm:grid-cols-2">
                  {a.items.map((item) => {
                    const st = statuses[item.key] ?? "pendiente";
                    return (
                      <label key={item.key} className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2 ring-1 ring-line">
                        <span className="min-w-0 flex-1 truncate text-sm">{item.label}</span>
                        <select
                          value={st}
                          onChange={(e) => setItem(item.key, e.target.value as HubStatus)}
                          className={`shrink-0 rounded-md border border-line bg-ink px-2 py-1 text-xs outline-none focus-visible:border-accent ${stColor(st)}`}
                        >
                          {STATUS_ORDER.map((s) => (
                            <option key={s} value={s} className="bg-ink text-fg">{STATUS_LABEL[s]}</option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HubDashboard() {
  return <HubShell><SaludContenido /></HubShell>;
}

function stColor(st: HubStatus): string {
  if (st === "completado") return "text-emerald-300";
  if (st === "en_proceso") return "text-amber-200";
  if (st === "no_aplica") return "text-faint";
  return "text-muted";
}
