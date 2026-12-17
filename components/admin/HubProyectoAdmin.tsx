"use client";

import { useCallback, useEffect, useState } from "react";
import { ProyectoVista } from "@/components/hub/ProyectoVista";
import {
  ESTADOS,
  ESTADO_KEYS,
  ETAPAS,
  SECCIONES,
  SECCION_KEYS,
  vistaCliente,
  type EstadoItem,
  type Project,
  type ProjectItem,
  type Seccion,
} from "@/lib/hub-proyecto";

const card = "rounded-2xl border border-line bg-surface/40 p-5";
const input =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-line-strong";
const btn =
  "rounded-lg border border-line bg-white/[0.06] px-3 py-2 text-sm font-medium hover:bg-white/[0.1] disabled:opacity-50";

type Draft = Partial<ProjectItem> & { section: Seccion; status: EstadoItem; title: string };
const nuevo = (section: Seccion): Draft => ({ section, status: "pendiente", title: "", shared: false });

/**
 * Estado del proyecto del cliente, del lado de RUN: se ve todo y cada ítem decide si lo ve el cliente.
 * "Ver como el cliente" muestra exactamente lo que recibe su Hub.
 */
export function HubProyectoAdmin({ userId }: { userId: string }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/hub/${userId}/project`);
    if (r.ok) setProjects((await r.json()).projects);
  }, [userId]);
  useEffect(() => {
    fetch(`/api/admin/hub/${userId}/project`)
      .then((r) => (r.ok ? r.json() : { projects: [] }))
      .then((d) => setProjects(d.projects ?? []));
  }, [userId]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/admin/hub/${userId}/project`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      setError(d.error ?? "No se pudo guardar.");
      return false;
    }
    setProjects(d.projects ?? []);
    return true;
  }

  if (projects === null) return <p className="text-sm text-faint">Cargando estado del proyecto…</p>;

  if (projects.length === 0) {
    return (
      <div className={card}>
        <h3 className="font-semibold">Estado del proyecto</h3>
        <p className="mt-1 text-sm text-muted">Todavía no hay un proyecto cargado para este cliente.</p>
        <div className="mt-3 flex gap-2">
          <input className={input} placeholder="Nombre del proyecto" value={name} onChange={(e) => setName(e.target.value)} />
          <button className={btn} disabled={busy || !name.trim()} onClick={() => act({ action: "create_project", name })}>
            Crear
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {projects.map((p) => (
        <div key={p.id} className={`${card} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Estado del proyecto</h3>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} /> Ver como el cliente
            </label>
          </div>

          {preview ? (
            <div className="rounded-xl border border-dashed border-line-strong p-4">
              <ProyectoVista project={vistaCliente(p)} mostrarEtapa={p.share_overview} />
              {vistaCliente(p).items.length === 0 && !p.share_overview && (
                <p className="text-sm text-faint">El cliente todavía no ve nada de este proyecto.</p>
              )}
            </div>
          ) : (
            <>
              <ProjectForm p={p} busy={busy} onSave={(v) => act({ action: "update_project", id: p.id, ...v })} />
              {SECCION_KEYS.map((s) => (
                <section key={s}>
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold">{SECCIONES[s]}</h4>
                    <button className="text-xs text-muted hover:text-fg" onClick={() => setDraft({ ...nuevo(s), project_id: p.id })}>
                      + Agregar
                    </button>
                  </div>
                  <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
                    {p.items
                      .filter((i) => i.section === s)
                      .map((i) => (
                        <li key={i.id} className="flex items-start gap-3 p-3 text-sm">
                          <label className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs" title="Visible para el cliente">
                            <input
                              type="checkbox"
                              checked={i.shared}
                              disabled={busy}
                              onChange={(e) => act({ action: "share_item", id: i.id, shared: e.target.checked })}
                            />
                            <span className={i.shared ? "text-emerald-300" : "text-faint"}>{i.shared ? "Cliente" : "Solo RUN"}</span>
                          </label>
                          <button className="min-w-0 flex-1 text-left" onClick={() => setDraft({ ...i })}>
                            <span className="font-medium">{i.title}</span>
                            {i.detail && <span className="block text-xs text-muted">{i.detail}</span>}
                          </button>
                          <span className="shrink-0 text-xs text-muted">
                            {[i.owner, i.when_label, ESTADOS[i.status]].filter(Boolean).join(" · ")}
                          </span>
                        </li>
                      ))}
                    {p.items.every((i) => i.section !== s) && <li className="p-3 text-xs text-faint">Nada cargado.</li>}
                  </ul>
                </section>
              ))}
            </>
          )}
        </div>
      ))}

      {draft && (
        <div className={`${card} space-y-3`}>
          <h4 className="font-semibold">{draft.id ? "Editar ítem" : "Nuevo ítem"}</h4>
          <div className="grid gap-3 md:grid-cols-2">
            <input className={input} placeholder="Título" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <select className={input} value={draft.section} onChange={(e) => setDraft({ ...draft, section: e.target.value as Seccion })}>
              {SECCION_KEYS.map((s) => <option key={s} value={s}>{SECCIONES[s]}</option>)}
            </select>
            <input className={input} placeholder="Detalle (opcional)" value={draft.detail ?? ""} onChange={(e) => setDraft({ ...draft, detail: e.target.value })} />
            <input className={input} placeholder="Responsable (RUN, cliente, contador…)" value={draft.owner ?? ""} onChange={(e) => setDraft({ ...draft, owner: e.target.value })} />
            <input className={input} placeholder="Cuándo (ej. Vie 18/12)" value={draft.when_label ?? ""} onChange={(e) => setDraft({ ...draft, when_label: e.target.value })} />
            <input className={input} placeholder="Enlace https:// (opcional)" value={draft.url ?? ""} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
            <select className={input} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as EstadoItem })}>
              {ESTADO_KEYS.map((s) => <option key={s} value={s}>{ESTADOS[s]}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.shared ?? false} onChange={(e) => setDraft({ ...draft, shared: e.target.checked })} /> Visible para el cliente
            </label>
          </div>
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              className={btn}
              disabled={busy || !draft.title.trim()}
              onClick={async () => (await act({ action: "upsert_item", ...draft, project_id: draft.project_id ?? projects[0]?.id })) && setDraft(null)}
            >
              Guardar
            </button>
            <button className={btn} onClick={() => setDraft(null)}>Cancelar</button>
            {draft.id && (
              <button
                className={`${btn} ml-auto text-rose-300`}
                disabled={busy}
                onClick={async () => (await act({ action: "delete_item", id: draft.id })) && setDraft(null)}
              >
                Borrar
              </button>
            )}
          </div>
        </div>
      )}
      <button className="text-xs text-faint hover:text-fg" onClick={load}>Actualizar</button>
    </div>
  );
}

function ProjectForm({ p, busy, onSave }: { p: Project; busy: boolean; onSave: (v: Record<string, unknown>) => void }) {
  const [v, setV] = useState({ name: p.name, stage: p.stage, headline: p.headline ?? "", summary: p.summary ?? "", share_overview: p.share_overview });
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <input className={input} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Nombre del proyecto" />
      <select className={input} value={v.stage} onChange={(e) => setV({ ...v, stage: Number(e.target.value) })} aria-label="Etapa">
        {ETAPAS.map((e, i) => <option key={e} value={i + 1}>{i + 1}. {e}</option>)}
      </select>
      <input className={`${input} md:col-span-2`} placeholder="Titular (la conclusión en una frase)" value={v.headline} onChange={(e) => setV({ ...v, headline: e.target.value })} />
      <textarea className={`${input} md:col-span-2`} rows={3} placeholder="Resumen" value={v.summary} onChange={(e) => setV({ ...v, summary: e.target.value })} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.share_overview} onChange={(e) => setV({ ...v, share_overview: e.target.checked })} /> El cliente ve la etapa, el titular y el resumen
      </label>
      <div className="md:text-right">
        <button className={btn} disabled={busy} onClick={() => onSave(v)}>Guardar proyecto</button>
      </div>
    </div>
  );
}

/** Personas del cliente con acceso a su Hub. RUN decide quién entra; nada se comparte por defecto. */
export function HubAccesoAdmin({ userId }: { userId: string }) {
  const [s, setS] = useState<{ members: { user_id: string; email: string | null }[]; status: string | null } | null>(null);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/admin/hub/${userId}/members`).then((r) => (r.ok ? r.json() : null)).then(setS);
  }, [userId]);

  async function call(method: string, body?: unknown, q = "") {
    setBusy(true);
    setMsg(null);
    const r = await fetch(`/api/admin/hub/${userId}/members${q}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(d.error ?? "No se pudo.");
    setS(d);
    if (d.invited !== undefined) setMsg(d.invited ? "Invitación enviada por email." : "Ya tenía cuenta: quedó asociada a este cliente.");
  }

  if (!s) return null;
  const active = s.status === "active";
  return (
    <div className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Acceso del cliente al Hub</h3>
        <button className={btn} disabled={busy} onClick={() => call("POST", { action: "set_access", active: !active })}>
          {active ? "Desactivar acceso" : "Activar acceso"}
        </button>
      </div>
      <p className="text-sm text-muted">
        {active
          ? "Activo: las personas de abajo entran a run72.app/hub y ven solo lo que marcaste para el cliente."
          : "Desactivado: nadie del cliente puede entrar todavía."}
      </p>
      <ul className="space-y-1 text-sm">
        {s.members.map((m) => (
          <li key={m.user_id} className="flex items-center justify-between gap-2">
            <span>{m.email}</span>
            <button className="text-xs text-rose-300" disabled={busy} onClick={() => call("DELETE", undefined, `?member=${m.user_id}`)}>
              Quitar
            </button>
          </li>
        ))}
        {s.members.length === 0 && <li className="text-faint">Sin personas invitadas.</li>}
      </ul>
      <div className="flex gap-2">
        <input className={input} type="email" placeholder="email@cliente.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className={btn} disabled={busy || !email.includes("@")} onClick={() => call("POST", { email }).then(() => setEmail(""))}>
          Invitar
        </button>
      </div>
      {msg && <p className="text-sm text-muted">{msg}</p>}
    </div>
  );
}
