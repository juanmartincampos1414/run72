"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

type Demo = {
  id: string;
  slug: string;
  title: string | null;
  tagline: string | null;
  url: string | null;
  enabled: boolean;
  info: Record<string, unknown> | null;
  updated_at: string;
};

function Toggle({ on, onChange, busy }: { on: boolean; onChange: (v: boolean) => void; busy?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={() => onChange(!on)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
        on ? "bg-emerald-500/80" : "bg-white/15",
        busy && "opacity-60",
      )}
    >
      <span
        className={cn("inline-block transform rounded-full bg-white transition-transform", on ? "translate-x-5" : "translate-x-1")}
        style={{ height: 18, width: 18 }}
      />
    </button>
  );
}

function asList(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String) : [];
}

export default function AdminDemosPage() {
  const [demos, setDemos] = useState<Demo[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const r = await fetch("/api/admin/lead-demo?all=1");
    if (r.ok) setDemos((await r.json()).demos);
  }
  useEffect(() => {
    load();
  }, []);

  async function toggle(slug: string, enabled: boolean) {
    setBusy(slug);
    setDemos((prev) => (prev ? prev.map((d) => (d.slug === slug ? { ...d, enabled } : d)) : prev));
    const r = await fetch("/api/admin/lead-demo", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, enabled }),
    });
    if (!r.ok) {
      // revertir
      setDemos((prev) => (prev ? prev.map((d) => (d.slug === slug ? { ...d, enabled: !enabled } : d)) : prev));
    }
    setBusy(null);
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight">Demos de producto</h1>
      <p className="mt-1 text-sm text-muted">
        Apps montadas en <span className="text-fg">run72.app/projects/&lt;slug&gt;</span>. El toggle prende o apaga la
        visibilidad para el cliente: apagada, muestra una pantalla de &ldquo;demo pausada&rdquo;.
      </p>

      <div className="mt-6 space-y-3">
        {demos === null && <p className="text-sm text-faint">Cargando…</p>}
        {demos?.length === 0 && <p className="text-sm text-faint">Todavía no hay demos registradas.</p>}
        {demos?.map((d) => {
          const highlights = asList(d.info?.highlights);
          const simulated = asList(d.info?.simulated);
          const identities = asList(d.info?.identities);
          return (
            <div key={d.id} className="rounded-2xl border border-line bg-surface/40 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{d.title || d.slug}</p>
                    <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-faint">/{d.slug}</span>
                  </div>
                  {d.tagline && <p className="mt-1 text-sm text-muted">{d.tagline}</p>}
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Toggle on={d.enabled} busy={busy === d.slug} onChange={(v) => toggle(d.slug, v)} />
                  <span className={cn("text-[11px] font-medium", d.enabled ? "text-emerald-400" : "text-faint")}>
                    {d.enabled ? "Visible" : "Pausada"}
                  </span>
                </div>
              </div>

              {typeof d.info?.summary === "string" && (
                <p className="mt-3 text-sm text-fg/80">{d.info.summary as string}</p>
              )}

              {(highlights.length > 0 || simulated.length > 0 || identities.length > 0) && (
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  {highlights.length > 0 && (
                    <InfoCol title="Incluye">{highlights}</InfoCol>
                  )}
                  {simulated.length > 0 && (
                    <InfoCol title="Simulado / demo">{simulated}</InfoCol>
                  )}
                  {identities.length > 0 && (
                    <InfoCol title="Accesos de prueba">{identities}</InfoCol>
                  )}
                </div>
              )}

              {d.url && (
                <div className="mt-4">
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-medium text-brand-cyan hover:underline"
                  >
                    Abrir demostración →
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function InfoCol({ title, children }: { title: string; children: string[] }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-faint">{title}</p>
      <ul className="space-y-1 text-[13px] text-muted">
        {children.map((it) => (
          <li key={it}>{it}</li>
        ))}
      </ul>
    </div>
  );
}
