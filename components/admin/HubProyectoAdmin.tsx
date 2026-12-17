"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, Pencil, UserPlus, X } from "lucide-react";
import { ProyectoVista } from "@/components/hub/ProyectoVista";
import { btnBorrar, btnPrincipal, btnSec, Campo, campo, Ventana } from "./HubUi";
import {
  ESTADOS, ESTADO_KEYS, ETAPAS, SECCIONES, SECCION_KEYS, vistaCliente,
  type EstadoItem, type Project, type ProjectItem, type Seccion,
} from "@/lib/hub-proyecto";

type Draft = Partial<ProjectItem> & { section: Seccion; status: EstadoItem; title: string; project_id: string };

/**
 * Proyecto del cliente del lado de RUN: la misma vista que recibe el cliente, con controles para editar
 * y decidir quién ve cada cosa. "Como lo ve el cliente" muestra exactamente lo que recibe su Hub.
 */
export function HubProyectoAdmin({ userId }: { userId: string }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editando, setEditando] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const cerrar = useCallback(() => {
    setDraft(null);
    setEditando(null);
    setError(null);
  }, []);

  useEffect(() => {
    fetch(`/api/admin/hub/${userId}/project`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setProjects(d.projects ?? []))
      .catch(() => setError("No se pudo cargar el proyecto. Recargá la página."));
  }, [userId]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/admin/hub/${userId}/project`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      setError(d?.error ?? "No sabemos si se guardó. Recargá la página antes de repetir.");
      return false;
    }
    setProjects(d?.projects ?? []);
    return true;
  }

  if (projects === null) return <p className="text-sm text-faint">{error ?? "Cargando…"}</p>;

  if (projects.length === 0) {
    return (
      <div className="max-w-xl rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-display text-lg font-medium">Todavía no hay un proyecto</h2>
        <p className="mt-1 text-sm text-muted">Crealo para mostrarle al cliente en qué etapa está y qué falta.</p>
        <div className="mt-5 flex gap-2">
          <input className={campo} placeholder="Nombre del proyecto" aria-label="Nombre del proyecto" value={name} onChange={(e) => setName(e.target.value)} />
          <button className={btnPrincipal} disabled={busy || !name.trim()} onClick={() => act({ action: "create_project", name })}>Crear</button>
        </div>
        {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-line bg-surface p-1" role="group" aria-label="Vista">
          {[{ v: false, t: "Edición", I: Pencil }, { v: true, t: "Como lo ve el cliente", I: Eye }].map(({ v, t, I }) => (
            <button key={t} type="button" aria-pressed={preview === v} onClick={() => setPreview(v)} className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm transition-colors ${preview === v ? "bg-surface-2 text-fg ring-1 ring-line-strong" : "text-muted hover:text-fg"}`}>
              <I size={16} strokeWidth={1.5} /> {t}
            </button>
          ))}
        </div>
      </div>
      {error && !draft && !editando && <p className="text-sm text-rose-300">{error}</p>}

      {projects.map((p) => {
        const cliente = vistaCliente(p);
        if (!preview) {
          return (
            <ProyectoVista
              key={p.id}
              project={p}
              mostrarEtapa
              edit={{
                busy,
                onEditProject: () => setEditando(p),
                onEdit: (i) => setDraft({ ...i }),
                onShare: (i, shared) => act({ action: "share_item", id: i.id, shared }),
                onAdd: (section) => setDraft({ section, status: "pendiente", title: "", shared: false, project_id: p.id }),
              }}
            />
          );
        }
        return cliente.items.length === 0 && !p.share_overview ? (
          <p key={p.id} className="text-sm text-faint">El cliente todavía no ve nada de este proyecto.</p>
        ) : (
          <ProyectoVista key={p.id} project={cliente} mostrarEtapa={p.share_overview} />
        );
      })}

      {editando && (
        <ProyectoForm p={editando} busy={busy} error={error} onClose={cerrar} onSave={async (v) => { if (await act({ action: "update_project", id: editando.id, ...v })) cerrar(); }} />
      )}
      {draft && (
        <ItemForm
          inicial={draft}
          busy={busy}
          error={error}
          onClose={cerrar}
          onSave={async (d) => { if (await act({ action: "upsert_item", ...d })) cerrar(); }}
          onDelete={async () => { if (await act({ action: "delete_item", id: draft.id })) cerrar(); }}
        />
      )}
    </div>
  );
}

function ItemForm({ inicial, busy, error, onClose, onSave, onDelete }: { inicial: Draft; busy: boolean; error: string | null; onClose: () => void; onSave: (d: Draft) => void; onDelete: () => void }) {
  const [d, setD] = useState(inicial);
  const [seguro, setSeguro] = useState(false);
  return (
    <Ventana titulo={d.id ? "Editar" : `Agregar a ${SECCIONES[d.section].toLowerCase()}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave(d); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Título" ancho><input autoFocus className={campo} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Campo>
          <Campo label="Detalle" ancho><textarea rows={3} className={`${campo} h-auto py-2`} value={d.detail ?? ""} onChange={(e) => setD({ ...d, detail: e.target.value })} /></Campo>
          <Campo label="Quién lo hace"><input className={campo} placeholder="RUN, Mónica, contador" value={d.owner ?? ""} onChange={(e) => setD({ ...d, owner: e.target.value })} /></Campo>
          <Campo label="Cuándo"><input className={campo} placeholder="Vie 18/12" value={d.when_label ?? ""} onChange={(e) => setD({ ...d, when_label: e.target.value })} /></Campo>
          <Campo label="Estado">
            <select className={campo} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as EstadoItem })}>
              {ESTADO_KEYS.map((s) => <option key={s} value={s} className="bg-ink">{ESTADOS[s]}</option>)}
            </select>
          </Campo>
          <Campo label="Sección">
            <select className={campo} value={d.section} onChange={(e) => setD({ ...d, section: e.target.value as Seccion })}>
              {SECCION_KEYS.map((s) => <option key={s} value={s} className="bg-ink">{SECCIONES[s]}</option>)}
            </select>
          </Campo>
          <Campo label="Enlace" ancho><input className={campo} placeholder="https://" value={d.url ?? ""} onChange={(e) => setD({ ...d, url: e.target.value })} /></Campo>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={d.shared ?? false} onChange={(e) => setD({ ...d, shared: e.target.checked })} /> Lo ve el cliente
          </label>
        </div>
        {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {d.id && (
            <button type="button" className={`${btnBorrar} mr-auto`} disabled={busy} onClick={() => (seguro ? onDelete() : setSeguro(true))}>
              {seguro ? "Sí, borrar" : "Borrar"}
            </button>
          )}
          <button type="button" className={`${btnSec} ${d.id ? "" : "ml-auto"}`} onClick={onClose}>Cancelar</button>
          <button className={btnPrincipal} disabled={busy || !d.title.trim()}>{busy ? "Guardando…" : "Guardar"}</button>
        </div>
      </form>
    </Ventana>
  );
}

function ProyectoForm({ p, busy, error, onClose, onSave }: { p: Project; busy: boolean; error: string | null; onClose: () => void; onSave: (v: Record<string, unknown>) => void }) {
  const [v, setV] = useState({ name: p.name, stage: p.stage, headline: p.headline ?? "", summary: p.summary ?? "", share_overview: p.share_overview });
  return (
    <Ventana titulo="Etapa y resumen" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
        <div className="grid gap-4">
          <Campo label="Etapa">
            <select className={campo} value={v.stage} onChange={(e) => setV({ ...v, stage: Number(e.target.value) })}>
              {ETAPAS.map((e, i) => <option key={e} value={i + 1} className="bg-ink">{i + 1}. {e}</option>)}
            </select>
          </Campo>
          <Campo label="Nombre del proyecto"><input className={campo} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Campo>
          <Campo label="Titular, la conclusión en una frase"><input className={campo} value={v.headline} onChange={(e) => setV({ ...v, headline: e.target.value })} /></Campo>
          <Campo label="Resumen"><textarea rows={4} className={`${campo} h-auto py-2`} value={v.summary} onChange={(e) => setV({ ...v, summary: e.target.value })} /></Campo>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={v.share_overview} onChange={(e) => setV({ ...v, share_overview: e.target.checked })} /> El cliente ve la etapa, el titular y el resumen
          </label>
        </div>
        {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={btnSec} onClick={onClose}>Cancelar</button>
          <button className={btnPrincipal} disabled={busy || !v.name.trim()}>{busy ? "Guardando…" : "Guardar"}</button>
        </div>
      </form>
    </Ventana>
  );
}

/** Personas del cliente con acceso a su Hub. RUN decide quién entra; nada se comparte por defecto. */
export function HubAccesoAdmin({ userId }: { userId: string }) {
  const [s, setS] = useState<{ members: { user_id: string; email: string | null }[]; status: string | null } | null>(null);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/admin/hub/${userId}/members`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setS)
      .catch(() => setMsg("No se pudo cargar. Recargá la página."));
  }, [userId]);

  async function call(method: string, body?: unknown, q = "") {
    setBusy(true);
    setMsg(null);
    const r = await fetch(`/api/admin/hub/${userId}/members${q}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok || !d) {
      setMsg(d?.error ?? "No sabemos si se aplicó. Recargá la página antes de repetir.");
      return false;
    }
    setS(d);
    if (d.invited !== undefined) setMsg(d.invited ? "Invitación enviada por email." : "Ya tenía cuenta: quedó asociada a este cliente.");
    return true;
  }

  if (!s) return <p className="text-sm text-faint">{msg ?? "Cargando…"}</p>;
  const active = s.status === "active";
  return (
    <div className="max-w-2xl space-y-4">
      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-medium">
            <span className={`size-2 rounded-full ${active ? "bg-emerald-300" : "bg-faint"}`} aria-hidden /> {active ? "Hub abierto" : "Hub cerrado"}
          </h2>
          <p className="mt-1 text-sm text-muted">{active ? "Las personas invitadas entran en run72.app/hub" : "Nadie del cliente puede entrar"}</p>
        </div>
        <button className={btnSec} disabled={busy} onClick={() => call("POST", { action: "set_access", active: !active })}>{active ? "Cerrar" : "Abrir"}</button>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-medium">Personas</h2>
        {s.members.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Todavía no invitaste a nadie.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {s.members.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 py-2.5">
                <span className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-xs font-medium ring-1 ring-line-strong" aria-hidden>{(m.email ?? "?").charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{m.email}</span>
                <button aria-label={`Quitar a ${m.email}`} title="Quitar" disabled={busy} onClick={() => window.confirm(`¿Quitarle el acceso a ${m.email}?`) && call("DELETE", undefined, `?member=${m.user_id}`)} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-rose-300">
                  <X size={16} strokeWidth={1.5} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={async (e) => { e.preventDefault(); if (await call("POST", { email })) setEmail(""); }}>
          <input className={campo} type="email" required placeholder="email@cliente.com" aria-label="Email a invitar" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className={btnPrincipal} disabled={busy || !email.includes("@")}><UserPlus size={16} strokeWidth={1.5} /> Invitar</button>
        </form>
        {msg && <p className="mt-3 text-sm text-muted" role="status">{msg}</p>}
      </section>
    </div>
  );
}
