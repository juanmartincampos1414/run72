"use client";

import { useEffect, useState } from "react";

/** Info de negocio que guardamos de la demo (jsonb flexible). */
type DemoInfo = {
  summary?: string;
  stack?: string;
  highlights?: string[];
  simulated?: string[];
  pending?: string[];
  identities?: { rol: string; quien: string; puede: string }[];
  guion?: string;
  repo?: string;
  zone_url?: string;
  local_path?: string;
  deploy?: string;
};

type Demo = {
  id: string;
  slug: string;
  title: string | null;
  tagline: string | null;
  url: string | null;
  enabled: boolean;
  info: DemoInfo | null;
  updated_at: string;
};

function List({ title, items, tone }: { title: string; items?: string[]; tone: "ok" | "warn" | "muted" }) {
  if (!items?.length) return null;
  const dot = tone === "ok" ? "text-brand-cyan" : tone === "warn" ? "text-amber-400" : "text-faint";
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-faint">{title}</p>
      <ul className="space-y-1">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-sm leading-relaxed text-muted">
            <span className={`mt-[2px] ${dot}`}>•</span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DemoPanel({ leadId }: { leadId: string }) {
  const [demo, setDemo] = useState<Demo | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`/api/admin/lead-demo?leadId=${encodeURIComponent(leadId)}`);
        const d = await r.json().catch(() => ({}));
        if (alive) setDemo(d.demo ?? null);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [leadId]);

  async function toggle() {
    if (!demo) return;
    setBusy(true);
    setErr("");
    const next = !demo.enabled;
    const r = await fetch("/api/admin/lead-demo", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: demo.slug, enabled: next }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      setErr(d.error || "No pude cambiar el estado.");
      return;
    }
    setDemo({ ...demo, enabled: next });
  }

  if (loading) return <p className="text-sm text-faint">Cargando demo…</p>;
  if (!demo)
    return (
      <p className="text-sm text-muted">
        No hay una demo vinculada a este lead todavía. Cuando montes una en{" "}
        <code className="text-faint">run72.app/projects/&lt;slug&gt;</code>, registrala en{" "}
        <code className="text-faint">lead_demos</code> para que aparezca acá.
      </p>
    );

  const info = demo.info ?? {};
  return (
    <div className="space-y-5">
      {/* Cabecera: estado + toggle + link */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink/40 p-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-fg">{demo.title || demo.slug}</span>
            <span
              className={`rounded-full border px-2 py-[2px] text-[10px] font-bold uppercase tracking-wide ${
                demo.enabled
                  ? "border-brand-cyan/40 text-brand-cyan"
                  : "border-faint/40 text-faint"
              }`}
            >
              {demo.enabled ? "Visible" : "Apagada"}
            </span>
          </div>
          {demo.tagline && <p className="mt-0.5 truncate text-xs text-muted">{demo.tagline}</p>}
        </div>
        <div className="flex items-center gap-2">
          {demo.url && (
            <a
              href={demo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-fg hover:border-brand-cyan/50"
            >
              Abrir demo ↗
            </a>
          )}
          <button
            onClick={toggle}
            disabled={busy}
            aria-pressed={demo.enabled}
            title={demo.enabled ? "Apagar para el cliente" : "Volver a mostrar al cliente"}
            className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50 ${
              demo.enabled ? "bg-brand-cyan/80" : "bg-faint/30"
            }`}
          >
            <span
              className={`absolute top-[3px] h-5 w-5 rounded-full bg-white transition-all ${
                demo.enabled ? "left-[26px]" : "left-[3px]"
              }`}
            />
          </button>
        </div>
      </div>

      <p className="text-xs text-faint">
        {demo.enabled
          ? "La demo está visible para el cliente en su link. Apagá el toggle si no avanza con la propuesta y deja de verse (muestra una pantalla de “no disponible”)."
          : "La demo está apagada: el cliente ve una pantalla de “no disponible”. Prendé el toggle para volver a mostrarla."}
      </p>

      {err && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{err}</p>
      )}

      {/* Info de negocio */}
      {info.summary && <p className="text-sm leading-relaxed text-muted">{info.summary}</p>}
      {info.stack && (
        <p className="text-xs leading-relaxed text-faint">
          <span className="font-semibold text-muted">Stack · </span>
          {info.stack}
        </p>
      )}

      <List title="Qué funciona de verdad" items={info.highlights} tone="ok" />
      <List title="Simulado como demostración (honesto)" items={info.simulated} tone="warn" />
      <List title="Falta para producción" items={info.pending} tone="muted" />

      {info.identities?.length ? (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-faint">
            Identidades de recorrido (sin contraseña)
          </p>
          <div className="overflow-hidden rounded-xl border border-line">
            <table className="w-full text-left text-xs">
              <tbody>
                {info.identities.map((id, i) => (
                  <tr key={i} className="border-b border-line/60 last:border-0">
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-fg">{id.rol}</td>
                    <td className="px-3 py-1.5 text-muted">{id.quien}</td>
                    <td className="px-3 py-1.5 text-faint">{id.puede}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {info.guion && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">Guion comercial (5 min)</p>
          <p className="text-sm leading-relaxed text-muted">{info.guion}</p>
        </div>
      )}

      {(info.repo || info.zone_url || info.deploy || info.local_path) && (
        <div className="rounded-xl border border-line bg-ink/40 p-3 text-xs leading-relaxed text-faint">
          {info.zone_url && (
            <p>
              <span className="font-semibold text-muted">Zona (deploy directo): </span>
              {info.zone_url}
            </p>
          )}
          {info.repo && (
            <p>
              <span className="font-semibold text-muted">Repo: </span>
              {info.repo}
            </p>
          )}
          {info.local_path && (
            <p>
              <span className="font-semibold text-muted">Local: </span>
              {info.local_path}
            </p>
          )}
          {info.deploy && (
            <p>
              <span className="font-semibold text-muted">Deploy: </span>
              {info.deploy}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
