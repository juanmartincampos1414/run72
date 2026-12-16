"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatARS } from "@/lib/pricing";
import { fechaAR, fechaHoraAR } from "@/lib/fecha";
import {
  ANTICIPO_LABEL,
  anticipoState,
  computeSla,
  saldoState,
} from "@/lib/sla";
import { SlaBar } from "@/components/admin/SlaBar";
import {
  PIPELINE_STAGES,
  CLOSED_PIPELINE_STAGES,
  LEAD_SOURCES,
  type Lead,
  type LeadStatus,
} from "@/lib/types";

function sourceLabel(key: string) {
  return LEAD_SOURCES.find((s) => s.key === key)?.label ?? key;
}

/**
 * Resumen corto de "de qué se trata" para la columna Proyecto, así no hay que
 * abrir cada propuesta. Prioriza el contenido real de la propuesta y, si no hay,
 * cae en el foco / resumen de conversación / notas de reunión. Nunca inventa.
 */
function leadBlurb(l: Lead): string | null {
  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const p = l.proposal as Record<string, unknown> | null;
  if (p && typeof p === "object") {
    const pilot = p.pilot as { hero?: { text?: unknown; title?: unknown } } | undefined;
    const pilotText = clean(pilot?.hero?.text);
    if (pilotText) return pilotText;
    if (Array.isArray(pilot?.hero?.title)) {
      const t = (pilot!.hero!.title as unknown[]).filter((x) => typeof x === "string").join(" ").trim();
      if (t) return t;
    }
    const summary = clean(p.summary);
    if (summary) return summary;
    const positioning = clean(p.positioning);
    if (positioning && positioning !== "Tu propuesta de RUN") return positioning;
    const phase1 = p.phase1 as { title?: unknown } | undefined;
    const ph = clean(phase1?.title);
    if (ph) return ph;
  }
  return clean(l.focus) ?? clean(l.conversation_summary) ?? clean(l.meeting_notes);
}

function stageTone(stage: string | null) {
  const s = PIPELINE_STAGES.find((x) => x.key === (stage ?? "nuevo")) ?? PIPELINE_STAGES[0];
  return s.tone === "won"
    ? "text-emerald-300"
    : s.tone === "lost"
      ? "text-red-300"
      : s.tone === "active"
        ? "text-brand-violet"
        : "text-faint";
}

/** Estado comercial editable inline (lo que movés en el seguimiento). */
function StageSelect({
  stage,
  onChange,
}: {
  stage: string | null;
  onChange: (next: string) => void;
}) {
  const value = stage ?? "nuevo";
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onClick={(e) => e.preventDefault()}
      className={`rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-medium outline-none focus:border-brand-violet ${stageTone(value)}`}
      title="Estado comercial"
    >
      {PIPELINE_STAGES.map((s) => (
        <option key={s.key} value={s.key} className="text-fg">
          {s.label}
        </option>
      ))}
    </select>
  );
}

const STATUS: { value: LeadStatus; label: string }[] = [
  { value: "nuevo", label: "Nuevo" },
  { value: "pendiente_validacion", label: "Pendiente de validación" },
  { value: "validado", label: "Validado" },
  { value: "rechazado_alcance", label: "Rechazado por alcance" },
  { value: "esperando_pago", label: "Esperando pago" },
  { value: "comprobante_recibido", label: "Comprobante recibido" },
  { value: "adelanto_pagado", label: "Adelanto pagado" },
  { value: "en_produccion", label: "En producción" },
  { value: "entregado", label: "Entregado" },
  { value: "cobrado_completo", label: "Cobrado completo" },
];

const STATUS_COLOR: Record<LeadStatus, string> = {
  nuevo: "text-muted",
  pendiente_validacion: "text-muted",
  validado: "text-brand-cyan",
  rechazado_alcance: "text-red-300",
  esperando_pago: "text-amber-300",
  comprobante_recibido: "text-brand-cyan",
  adelanto_pagado: "text-brand-cyan",
  en_produccion: "text-amber-300",
  entregado: "text-violet-300",
  cobrado_completo: "text-emerald-400",
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", whatsapp: "", email: "", idea: "", budget: "" });
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fSource, setFSource] = useState("all");
  const [fVertical, setFVertical] = useState("all");
  // Triage de bandeja: qué leads mostramos según su estado de acción.
  const [fTriage, setFTriage] = useState<"pendientes" | "cerrados" | "archivados" | "todos">(
    "pendientes",
  );
  const [fStage, setFStage] = useState("all");
  const [onlyFollowup, setOnlyFollowup] = useState(false);
  // Gasto real de pauta traído de Meta (histórico). null = aún no cargó / no configurado.
  const [metaSpend, setMetaSpend] = useState<{ ready: boolean; spend: number; currency: string | null } | null>(null);

  async function load() {
    const r = await fetch("/api/admin/leads");
    if (!r.ok) {
      setError("No se pudieron cargar los leads.");
      return;
    }
    setLeads((await r.json()).leads);
  }

  useEffect(() => {
    load();
  }, []);

  // Traer el invertido real de la cuenta de Meta (si está configurada la integración).
  useEffect(() => {
    fetch("/api/admin/finanzas/meta-ads?scope=lifetime")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && j.ready && !j.error) setMetaSpend({ ready: true, spend: j.spend, currency: j.currency });
      })
      .catch(() => {});
  }, []);

  async function changeStatus(id: string, status: LeadStatus) {
    setLeads((prev) =>
      prev ? prev.map((l) => (l.id === id ? { ...l, status } : l)) : prev,
    );
    await fetch(`/api/admin/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este lead?")) return;
    setLeads((prev) => (prev ? prev.filter((l) => l.id !== id) : prev));
    await fetch(`/api/admin/leads/${id}`, { method: "DELETE" });
  }

  // Actualiza campos comerciales (pipeline, seguimiento, archivado) con update optimista.
  async function patchCrm(id: string, crm: Record<string, unknown>) {
    setLeads((prev) => (prev ? prev.map((l) => (l.id === id ? { ...l, ...crm } : l)) : prev));
    await fetch(`/api/admin/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crm }),
    });
  }

  async function doAction(id: string, action: string, reason?: string) {
    const r = await fetch(`/api/admin/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason }),
    });
    if (r.ok) {
      const { lead } = await r.json();
      setLeads((prev) => (prev ? prev.map((l) => (l.id === id ? lead : l)) : prev));
    }
  }

  async function createLead() {
    setCreating(true);
    setFormError(null);
    try {
      const r = await fetch("/api/admin/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await r.json();
      if (!r.ok) {
        setFormError(data.error || "No se pudo crear el lead.");
      } else {
        setForm({ name: "", whatsapp: "", email: "", idea: "", budget: "" });
        setShowForm(false);
        await load();
      }
    } catch {
      setFormError("No se pudo crear el lead.");
    }
    setCreating(false);
  }

  // Opciones de filtro presentes en los datos
  const filterOptions = useMemo(() => {
    const sources = new Set<string>();
    const verticals = new Set<string>();
    for (const l of leads ?? []) {
      if (l.source) sources.add(l.source);
      if (l.vertical) verticals.add(l.vertical);
    }
    return { sources: [...sources], verticals: [...verticals].sort() };
  }, [leads]);

  // Capa comercial: fuente + rubro. Alimenta las métricas (no se recorta por triage).
  const filtered = useMemo(() => {
    return (leads ?? []).filter(
      (l) =>
        (fSource === "all" || l.source === fSource) &&
        (fVertical === "all" || (l.vertical ?? "") === fVertical),
    );
  }, [leads, fSource, fVertical]);

  const isClosed = (l: Lead) => CLOSED_PIPELINE_STAGES.includes(l.pipeline_stage ?? "nuevo");

  const followupCount = useMemo(
    () => filtered.filter((l) => l.needs_followup && !l.archived).length,
    [filtered],
  );

  const triageCounts = useMemo(() => {
    let pendientes = 0;
    let cerrados = 0;
    let archivados = 0;
    for (const l of filtered) {
      if (l.archived) archivados++;
      else if (isClosed(l)) cerrados++;
      else pendientes++;
    }
    return { pendientes, cerrados, archivados, todos: filtered.length };
  }, [filtered]);

  // Capa de bandeja: triage + etapa + seguimiento. Alimenta SOLO la tabla.
  const visible = useMemo(() => {
    return filtered.filter((l) => {
      const archived = Boolean(l.archived);
      const closed = isClosed(l);
      const triageOk =
        fTriage === "todos"
          ? true
          : fTriage === "archivados"
            ? archived
            : fTriage === "cerrados"
              ? closed && !archived
              : /* pendientes */ !archived && !closed;
      const stageOk = fStage === "all" || (l.pipeline_stage ?? "nuevo") === fStage;
      const followupOk = !onlyFollowup || Boolean(l.needs_followup);
      return triageOk && stageOk && followupOk;
    });
  }, [filtered, fTriage, fStage, onlyFollowup]);

  // Orden inteligente: SLA vencido → menos tiempo restante → más reciente
  const sortedLeads = useMemo(() => {
    if (!leads) return null;
    return visible
      .map((l) => ({ l, sla: computeSla(l.production_started_at, l.estimated_delivery_at) }))
      .sort((a, b) => {
        if (a.sla.active && b.sla.active) return a.sla.remainingH - b.sla.remainingH;
        if (a.sla.active) return -1;
        if (b.sla.active) return 1;
        return new Date(b.l.created_at).getTime() - new Date(a.l.created_at).getTime();
      })
      .map((x) => x.l);
  }, [leads, visible]);

  const metrics = useMemo(() => {
    const list = filtered;
    const won = list.filter((l) => l.pipeline_stage === "ganado");
    // Invertido en pauta: gasto real de Meta si la integración está configurada;
    // si no, suma del costo de adquisición cargado a mano por lead.
    const acqManual = list.reduce((s, l) => s + (Number(l.acquisition_cost) || 0), 0);
    const invertido = metaSpend?.ready ? metaSpend.spend : acqManual;
    const ingresos = won.reduce((s, l) => s + (Number(l.project_value) || 0), 0);
    const costos = won.reduce((s, l) => s + (Number(l.project_cost) || 0), 0);
    return {
      total: list.length,
      won: won.length,
      invertido,
      invertidoFromMeta: Boolean(metaSpend?.ready),
      cac: won.length ? Math.round(invertido / won.length) : 0,
      ticket: won.length ? Math.round(ingresos / won.length) : 0,
      conversion: list.length ? Math.round((won.length / list.length) * 100) : 0,
      margen: ingresos - costos,
      hot: list.filter((l) => l.hot).length,
    };
  }, [filtered, metaSpend]);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Leads</h1>
          <p className="mt-1 text-sm text-muted">
            Los leads de pauta (Centralize) y del cotizador entran acá automáticamente.
          </p>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="shrink-0 rounded-full border border-line px-4 py-2 text-sm text-fg transition hover:border-brand-violet"
        >
          {showForm ? "Cerrar" : "+ Agregar lead"}
        </button>
      </div>

      {showForm && (
        <div className="mt-4 rounded-2xl border border-line bg-surface/40 p-4">
          <p className="mb-3 text-xs text-faint">Carga manual (por si la integración con Centralize no lo tomó).</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              placeholder="Nombre *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-line bg-ink/40 px-3 py-2 text-sm outline-none focus:border-brand-violet"
            />
            <input
              placeholder="WhatsApp (ej: +54 9 11 5555-5555)"
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
              className="rounded-lg border border-line bg-ink/40 px-3 py-2 text-sm outline-none focus:border-brand-violet"
            />
            <input
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-lg border border-line bg-ink/40 px-3 py-2 text-sm outline-none focus:border-brand-violet"
            />
            <select
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: e.target.value })}
              className="rounded-lg border border-line bg-ink/40 px-3 py-2 text-sm text-fg outline-none focus:border-brand-violet"
            >
              <option value="">Presupuesto (opcional)</option>
              <option value="3.000USD-5.000USD">3.000USD-5.000USD</option>
              <option value="5.000USD-8.000USD">5.000USD-8.000USD</option>
              <option value="Más de 8.000">Más de 8.000</option>
            </select>
            <textarea
              placeholder="Idea / nota (opcional)"
              value={form.idea}
              onChange={(e) => setForm({ ...form, idea: e.target.value })}
              rows={2}
              className="resize-y rounded-lg border border-line bg-ink/40 px-3 py-2 text-sm outline-none focus:border-brand-violet sm:col-span-2"
            />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button
              onClick={createLead}
              disabled={creating || (!form.name.trim() && !form.email.trim() && !form.whatsapp.trim())}
              className="rounded-full bg-[linear-gradient(100deg,#ff8a4c,#ff6a2a_50%,#dc5000)] px-5 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {creating ? "Creando…" : "Crear lead"}
            </button>
            {formError && <span className="text-sm text-red-300">{formError}</span>}
          </div>
        </div>
      )}

      {/* Triage de bandeja: qué requiere acción vs. qué ya está cerrado/archivado */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="text-xs text-faint">Ver:</span>
        {(
          [
            { key: "pendientes", label: "Pendientes de acción", n: triageCounts.pendientes },
            { key: "cerrados", label: "Cerrados", n: triageCounts.cerrados },
            { key: "archivados", label: "Archivados", n: triageCounts.archivados },
            { key: "todos", label: "Todos", n: triageCounts.todos },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setFTriage(t.key)}
            className={`rounded-full px-3 py-1.5 text-xs transition ${
              fTriage === t.key
                ? "bg-brand-violet/20 text-brand-violet ring-1 ring-brand-violet/40"
                : "border border-line text-muted hover:text-fg"
            }`}
          >
            {t.label} <span className="tabular-nums opacity-70">· {t.n}</span>
          </button>
        ))}
        <button
          onClick={() => setOnlyFollowup((v) => !v)}
          className={`rounded-full px-3 py-1.5 text-xs transition ${
            onlyFollowup
              ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
              : "border border-line text-muted hover:text-fg"
          }`}
          title="Solo los marcados para seguimiento"
        >
          ⭐ Seguimiento <span className="tabular-nums opacity-70">· {followupCount}</span>
        </button>
      </div>

      {/* Filtros finos: etapa comercial, fuente y rubro */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-xs text-faint">Filtrar:</span>
        <select
          value={fStage}
          onChange={(e) => setFStage(e.target.value)}
          className="rounded-full border border-line bg-ink/40 px-3 py-1.5 text-xs text-fg outline-none focus:border-brand-violet"
        >
          <option value="all">Todas las etapas</option>
          {PIPELINE_STAGES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        {filterOptions.sources.length > 0 && (
          <select
            value={fSource}
            onChange={(e) => setFSource(e.target.value)}
            className="rounded-full border border-line bg-ink/40 px-3 py-1.5 text-xs text-fg outline-none focus:border-brand-violet"
          >
            <option value="all">Todas las fuentes</option>
            {filterOptions.sources.map((s) => (
              <option key={s} value={s}>{sourceLabel(s)}</option>
            ))}
          </select>
        )}
        {filterOptions.verticals.length > 0 && (
          <select
            value={fVertical}
            onChange={(e) => setFVertical(e.target.value)}
            className="rounded-full border border-line bg-ink/40 px-3 py-1.5 text-xs text-fg outline-none focus:border-brand-violet"
          >
            <option value="all">Todos los rubros</option>
            {filterOptions.verticals.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        )}
        {(fSource !== "all" || fVertical !== "all" || fStage !== "all" || onlyFollowup || fTriage !== "pendientes") && (
          <button
            onClick={() => {
              setFSource("all");
              setFVertical("all");
              setFStage("all");
              setOnlyFollowup(false);
              setFTriage("pendientes");
            }}
            className="rounded-full px-2 py-1 text-xs text-muted hover:text-fg"
          >
            Limpiar ✕
          </button>
        )}
        <span className="text-xs text-faint">· {visible.length} en vista</span>
      </div>

      {/* Métricas comerciales */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Total leads" value={String(metrics.total)} />
        <Metric label="Ganados" value={String(metrics.won)} />
        <Metric label="Conversión" value={`${metrics.conversion}%`} />
        <Metric label="🔥 Hot leads" value={String(metrics.hot)} />
        <Metric label={metrics.invertidoFromMeta ? "Invertido (pauta · Meta)" : "Invertido (pauta)"} value={formatARS(metrics.invertido)} />
        <Metric label="CAC" value={metrics.won ? formatARS(metrics.cac) : "—"} />
        <Metric label="Ticket promedio" value={metrics.won ? formatARS(metrics.ticket) : "—"} />
        <Metric label="Margen (ganados)" value={formatARS(metrics.margen)} />
      </div>

      {error && <p className="mt-6 text-sm text-red-300">{error}</p>}

      {/* Tabla */}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-faint">
              <Th>Fecha</Th>
              <Th>Contacto</Th>
              <Th>Proyecto</Th>
              <Th>Total</Th>
              <Th>Adelanto</Th>
              <Th>Score</Th>
              <Th>Estado</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody>
            {leads === null && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-faint">
                  Cargando…
                </td>
              </tr>
            )}
            {leads?.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-faint">
                  Todavía no hay leads.
                </td>
              </tr>
            )}
            {sortedLeads?.map((l) => (
              <tr key={l.id} className="border-b border-line/60 align-top">
                <Td className="whitespace-nowrap text-faint">
                  {fechaAR(l.created_at)}
                </Td>
                <Td>
                  <Link href={`/admin/leads/${l.id}`} className="font-medium text-fg hover:text-brand-cyan">
                    {l.name}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <StageSelect
                      stage={l.pipeline_stage}
                      onChange={(v) => patchCrm(l.id, { pipeline_stage: v })}
                    />
                    {l.needs_followup && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300" title="Marcado para seguimiento">
                        ⭐ Seguimiento
                      </span>
                    )}
                    {l.archived && (
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-faint">Archivado</span>
                    )}
                    {l.source && <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] text-faint">{sourceLabel(l.source)}</span>}
                  </div>
                  {l.company && <div className="mt-0.5 text-xs text-faint">{l.company}</div>}
                  <div className="text-xs text-muted">{l.email}</div>
                  {l.whatsapp && (
                    <div className="text-xs text-faint">WhatsApp: {l.whatsapp}</div>
                  )}
                </Td>
                <Td>
                  <div className="text-fg">{l.project_label ?? "—"}</div>
                  {(() => {
                    const blurb = leadBlurb(l);
                    return blurb ? (
                      <div
                        className="mt-1 line-clamp-2 max-w-sm text-xs leading-snug text-muted"
                        title={blurb}
                      >
                        {blurb}
                      </div>
                    ) : null;
                  })()}
                  {l.addons?.length > 0 && (
                    <div className="mt-0.5 text-xs text-faint">
                      {l.addons.map((a) => a.name).join(", ")}
                    </div>
                  )}
                  {l.microservices_selected?.length > 0 && (
                    <div className="mt-0.5 text-xs text-brand-cyan/80">
                      +{l.microservices_selected.length} microservicios
                    </div>
                  )}
                  {(l.objective || l.timing) && (
                    <div className="mt-0.5 text-xs text-faint">
                      {[l.objective, l.timing].filter(Boolean).join(" · ")}
                    </div>
                  )}
                  {l.urgency_note && (
                    <div className="mt-1 max-w-xs truncate text-xs text-faint" title={l.urgency_note}>
                      “{l.urgency_note}”
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    {(l.proposal || typeof l.preview_rating === "number") && (
                      <a
                        href={`/proyecto/${l.slug ?? l.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded bg-brand-cyan/15 px-1.5 py-0.5 font-medium text-brand-cyan hover:bg-brand-cyan/25"
                        title="Abrir la propuesta que ve el cliente"
                      >
                        📄 Ver propuesta ↗
                      </a>
                    )}
                    {typeof l.preview_rating === "number" && (
                      <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-muted">
                        Preview {l.preview_rating}/10
                      </span>
                    )}
                    {l.files?.length > 0 &&
                      l.files.map((f) => (
                        <a
                          key={f.url}
                          href={f.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded bg-white/[0.05] px-1.5 py-0.5 text-brand-cyan hover:underline"
                        >
                          📎 {f.name.length > 16 ? f.name.slice(0, 14) + "…" : f.name}
                        </a>
                      ))}
                  </div>
                  {l.preview_comments && (
                    <div className="mt-1 max-w-xs truncate text-xs text-faint" title={l.preview_comments}>
                      💬 {l.preview_comments}
                    </div>
                  )}
                </Td>
                <Td className="whitespace-nowrap tabular-nums">{formatARS(l.total_ars)}</Td>
                <Td className="text-muted">
                  <div className="tabular-nums">{formatARS(l.deposit_ars)}</div>
                  <div className="mt-1 flex flex-col gap-1">
                    <span className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-medium ${ANTICIPO_LABEL[anticipoState(l)].cls}`}>
                      {ANTICIPO_LABEL[anticipoState(l)].label}
                    </span>
                    <span className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-medium ${saldoState(l).cls}`}>
                      {saldoState(l).label}
                    </span>
                  </div>
                  {l.payment_status === "approved" && (
                    <div className="mt-1 text-[10px] leading-tight text-emerald-400/80">
                      MP {l.payment_id ? `#${l.payment_id}` : ""}
                      {l.production_started_at && (
                        <span className="block text-faint">
                          {fechaHoraAR(l.production_started_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      )}
                    </div>
                  )}
                </Td>
                <Td>
                  <span className="tabular-nums">{l.score}</span>
                  {l.hot && (
                    <span className="ml-1 rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-medium text-orange-300">
                      🔥
                    </span>
                  )}
                  {l.requires_manual_review && (
                    <div
                      className="mt-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
                      title={`Complexity score: ${l.complexity_score}`}
                    >
                      ⚠ Requiere revisión
                    </div>
                  )}
                </Td>
                <Td>
                  <select
                    value={l.status}
                    onChange={(e) => changeStatus(l.id, e.target.value as LeadStatus)}
                    className={`rounded-lg border border-line bg-surface px-2 py-1.5 text-xs outline-none ${STATUS_COLOR[l.status]}`}
                  >
                    {STATUS.map((s) => (
                      <option key={s.value} value={s.value} className="text-fg">
                        {s.label}
                      </option>
                    ))}
                  </select>
                  {l.production_started_at && l.status === "en_produccion" && (
                    <div className="mt-2">
                      <SlaBar
                        startedAt={l.production_started_at}
                        deadlineAt={l.estimated_delivery_at}
                        compact
                      />
                    </div>
                  )}
                </Td>
                <Td>
                  <div className="flex flex-col items-start gap-1.5">
                    <button
                      onClick={() => patchCrm(l.id, { needs_followup: !l.needs_followup })}
                      className={`text-[11px] transition-colors ${
                        l.needs_followup ? "text-amber-300" : "text-faint hover:text-amber-300"
                      }`}
                    >
                      {l.needs_followup ? "⭐ Quitar seguimiento" : "☆ Marcar seguimiento"}
                    </button>
                    <button
                      onClick={() => patchCrm(l.id, { archived: !l.archived })}
                      className="text-[11px] text-faint transition-colors hover:text-fg"
                    >
                      {l.archived ? "↩ Desarchivar" : "✓ Archivar"}
                    </button>
                    {l.comprobante_url && (
                      <a
                        href={l.comprobante_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-brand-cyan hover:underline"
                        title={
                          l.comprobante_uploaded_at
                            ? fechaHoraAR(l.comprobante_uploaded_at)
                            : undefined
                        }
                      >
                        📄 Comprobante{l.comprobante_status ? ` (${l.comprobante_status})` : ""}
                      </a>
                    )}
                    {l.comprobante_status === "recibido" && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => doAction(l.id, "approve_payment")}
                          className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                        >
                          Aprobar pago
                        </button>
                        <button
                          onClick={() => doAction(l.id, "reject_payment")}
                          className="rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/25"
                        >
                          Rechazar
                        </button>
                      </div>
                    )}
                    {l.rejection_reason && (
                      <span className="max-w-[160px] truncate text-[11px] text-red-300" title={l.rejection_reason}>
                        ⛔ {l.rejection_reason}
                      </span>
                    )}
                    <button
                      onClick={() => {
                        const reason = prompt("Motivo del rechazo por alcance:");
                        if (reason !== null) doAction(l.id, "reject_scope", reason);
                      }}
                      className="text-[11px] text-faint hover:text-amber-300"
                    >
                      Rechazar por alcance
                    </button>
                    <button
                      onClick={() => remove(l.id)}
                      className="text-[11px] text-faint transition-colors hover:text-red-300"
                    >
                      Eliminar
                    </button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface/40 p-4">
      <p className="text-xs text-faint">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-4 py-3 font-medium">{children}</th>;
}
function Td({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <td className={`px-4 py-3 ${className}`}>{children}</td>;
}
