"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Eye, EyeOff, Plus, Trash2, Upload } from "lucide-react";
import { urlCorta } from "@/lib/hub-proyecto";
import { btnPrincipal, btnSec, Campo, campo, Ventana } from "./HubUi";

type CredItem = { id: string; service_name: string; username: string | null; email: string | null; url: string | null; hasPassword: boolean; hasNotes: boolean };
const VACIO = { service_name: "", username: "", email: "", url: "", password: "", notes: "" };
const tacho = "flex size-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-rose-300";
const vacioCls = "rounded-2xl border border-line bg-surface p-6 text-sm text-muted";
const errorDe = async (r: Response | null, def: string) => ((await r?.json().catch(() => null))?.error as string | undefined) ?? def;

export function CredentialsManager({ userId }: { userId: string }) {
  const [items, setItems] = useState<CredItem[] | null>(null);
  const [vaultReady, setVaultReady] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(VACIO);
  const [revealed, setRevealed] = useState<Record<string, { password: string | null; notes: string | null }>>({});
  const cerrar = useCallback(() => { setOpen(false); setForm(VACIO); setError(null); }, []);
  const base = `/api/admin/hub/${userId}/credentials`;

  const load = useCallback(() =>
    fetch(base)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => { setItems(j.credentials ?? []); setVaultReady(j.vaultReady !== false); })
      .catch(() => setError("No se pudo cargar. Recargá la página.")), [base]);
  useEffect(() => { load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError(await errorDe(r, "No sabemos si se guardó. Recargá la página antes de repetir."));
    cerrar();
    load();
  }

  async function reveal(id: string) {
    if (revealed[id]) return setRevealed((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)));
    const r = await fetch(`${base}/reveal`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!r?.ok) return setError(await errorDe(r, "No se pudo mostrar."));
    const j = await r.json();
    setRevealed((m) => ({ ...m, [id]: j }));
  }

  async function remove(c: CredItem) {
    if (!window.confirm(`¿Borrar el acceso a ${c.service_name}? No se puede deshacer.`)) return;
    const r = await fetch(`${base}?id=${c.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) setError(await errorDe(r, "No se pudo borrar."));
    load();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">El cliente también los ve en su Hub. Las contraseñas se guardan cifradas</p>
        <button className={btnPrincipal} onClick={() => setOpen(true)} disabled={!vaultReady}><Plus size={16} strokeWidth={1.5} /> Agregar acceso</button>
      </div>
      {!vaultReady && <p className="mt-3 text-sm text-rose-300">La bóveda no está configurada (falta HUB_VAULT_KEY).</p>}
      {error && !open && <p className="mt-3 text-sm text-rose-300">{error}</p>}

      <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items?.length === 0 && <li className={`${vacioCls} col-span-full`}>Todavía no hay accesos guardados.</li>}
        {items?.map((c) => {
          const v = revealed[c.id];
          return (
            <li key={c.id} className="rounded-xl border border-line bg-surface p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-medium ring-1 ring-line" aria-hidden>{c.service_name.charAt(0).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium leading-snug">{c.service_name}</p>
                  <p className="truncate text-sm text-muted">{[c.username, c.email].filter(Boolean).join(" · ") || "Sin usuario cargado"}</p>
                  {c.url && <p className="truncate text-xs text-faint">{urlCorta(c.url)}</p>}
                </div>
                <button aria-label={`Borrar ${c.service_name}`} className={`-mr-2 -mt-1 ${tacho}`} onClick={() => remove(c)}><Trash2 size={16} strokeWidth={1.5} /></button>
              </div>
              {(c.hasPassword || c.hasNotes) && (
                <div className="mt-4 flex items-start justify-between gap-3 rounded-lg bg-ink px-3 py-2.5 ring-1 ring-line">
                  <div className="min-w-0 text-sm">
                    {c.hasPassword && <p className="break-all font-mono">{v ? v.password : "••••••••••"}</p>}
                    {c.hasNotes && <p className="whitespace-pre-wrap text-muted">{v ? v.notes : "Notas ocultas"}</p>}
                  </div>
                  <button aria-label={v ? "Ocultar" : "Mostrar"} onClick={() => reveal(c.id)} className="mt-0.5 text-muted hover:text-fg">{v ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {open && (
        <Ventana titulo="Agregar acceso" onClose={cerrar}>
          <form onSubmit={add}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Servicio"><input autoFocus className={campo} value={form.service_name} onChange={(e) => setForm({ ...form, service_name: e.target.value })} /></Campo>
              <Campo label="Dirección web"><input className={campo} placeholder="https://" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></Campo>
              <Campo label="Usuario"><input className={campo} autoComplete="off" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Campo>
              <Campo label="Email"><input className={campo} autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Campo>
              <Campo label="Contraseña"><input type="password" autoComplete="new-password" className={campo} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Campo>
              <Campo label="Notas"><input className={campo} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Campo>
            </div>
            {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={btnSec} onClick={cerrar}>Cancelar</button>
              <button className={btnPrincipal} disabled={busy || !form.service_name.trim()}>{busy ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        </Ventana>
      )}
    </div>
  );
}

type DocItem = { id: string; name: string; size: number; folder: string; created_at: string; url: string | null };
const HUB_FOLDERS = ["Contratos", "Facturas", "Marca", "Legal", "Impuestos", "General"];

export function DocumentsManager({ userId }: { userId: string }) {
  const [docs, setDocs] = useState<DocItem[] | null>(null);
  const [folder, setFolder] = useState("Contratos");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/admin/hub/${userId}/documents`;

  const load = useCallback(() =>
    fetch(base)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setDocs(j.documents ?? []))
      .catch(() => setError("No se pudo cargar. Recargá la página.")), [base]);
  useEffect(() => { load(); }, [load]);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", folder);
    const r = await fetch(base, { method: "POST", body: fd }).catch(() => null);
    setBusy(false);
    if (!r?.ok) setError(await errorDe(r, "No sabemos si se subió. Recargá la página antes de repetir."));
    load();
  }

  async function remove(d: DocItem) {
    if (!window.confirm(`¿Borrar ${d.name}? No se puede deshacer.`)) return;
    const r = await fetch(`${base}?id=${d.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) setError(await errorDe(r, "No se pudo borrar."));
    load();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">El cliente también los ve en su Hub. PDF, Word, Excel o imagen, hasta 20 MB</p>
        <div className="flex items-center gap-2">
          <select aria-label="Carpeta" className={`${campo} w-auto`} value={folder} onChange={(e) => setFolder(e.target.value)}>
            {HUB_FOLDERS.map((f) => <option key={f} value={f} className="bg-ink">{f}</option>)}
          </select>
          <label className={`${btnPrincipal} cursor-pointer focus-within:ring-2 focus-within:ring-accent`}>
            <Upload size={16} strokeWidth={1.5} /> {busy ? "Subiendo…" : "Subir"}
            <input type="file" className="sr-only" disabled={busy} accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          </label>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}

      <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {docs?.length === 0 && <li className={`${vacioCls} col-span-full`}>Todavía no hay documentos.</li>}
        {docs?.map((d) => (
          <li key={d.id} className="flex items-start gap-4 rounded-xl border border-line bg-surface p-5">
            <span className="flex h-12 w-10 shrink-0 items-end justify-center rounded-lg bg-surface-2 pb-2 font-mono text-[10px] text-muted ring-1 ring-line" aria-hidden>{(d.name.split(".").pop() ?? "").slice(0, 4).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-[15px] font-medium leading-snug">{d.name}</p>
              <p className="mt-1 text-xs tabular-nums text-faint">{d.folder} · {new Date(d.created_at).toLocaleDateString("es-AR")} · {Math.ceil(d.size / 1024)} KB</p>
              {d.url && <a href={d.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium hover:bg-surface-2">Abrir <ArrowUpRight size={14} strokeWidth={1.5} /></a>}
            </div>
            <button aria-label={`Borrar ${d.name}`} className={`-mr-2 -mt-1 ${tacho}`} onClick={() => remove(d)}><Trash2 size={16} strokeWidth={1.5} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
