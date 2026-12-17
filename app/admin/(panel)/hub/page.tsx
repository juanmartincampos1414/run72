"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Trash2 } from "lucide-react";
import { ETAPAS } from "@/lib/hub-proyecto";

type Company = {
  user_id: string;
  company_name: string | null;
  email: string | null;
  subscription_status: string;
  stage: number | null;
  members: number;
  documents: number;
  credentials: number;
};

const STATUSES = ["active", "suspended", "cancelled"];
const LABEL: Record<string, string> = { active: "Activa", suspended: "Suspendida", cancelled: "Cancelada" };
const nombre = (c: Company) => (c.company_name || c.email || "Sin nombre").trim();
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** En qué situación está el acceso, en palabras: "Activa" sola no alcanza si no hay nadie invitado. */
function acceso(c: Company): string {
  if (c.subscription_status !== "active") return "El cliente no puede entrar";
  if (c.members === 0) return "Sin personas invitadas";
  return plural(c.members, "persona con acceso", "personas con acceso");
}

export default function AdminHubPage() {
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borrar, setBorrar] = useState<Company | null>(null);

  async function load() {
    const r = await fetch("/api/admin/hub").catch(() => null);
    if (r?.ok) setCompanies((await r.json()).companies);
    else setError("No se pudo cargar la lista. Recargá la página.");
  }
  useEffect(() => {
    fetch("/api/admin/hub")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setCompanies(d.companies))
      .catch(() => setError("No se pudo cargar la lista. Recargá la página."));
  }, []);

  async function setStatus(userId: string, subscription_status: string) {
    setError(null);
    const r = await fetch("/api/admin/hub", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, subscription_status }),
    }).catch(() => null);
    if (!r?.ok) setError("No se pudo cambiar el estado.");
    await load();
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight">Business Hub</h1>
      <p className="mt-1 text-sm text-muted">Tus clientes. Entrá a cada uno para ver su proyecto, elegir qué le compartís y darle acceso.</p>

      {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}

      <ul className="mt-6 space-y-3">
        {companies === null && !error && <li className="text-sm text-faint">Cargando…</li>}
        {companies?.length === 0 && <li className="text-sm text-faint">Todavía no hay empresas.</li>}
        {companies?.map((c) => (
          <li key={c.user_id} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface/40 p-4 transition-colors hover:border-line-strong md:flex-row md:items-center">
            <Link href={`/admin/hub/${c.user_id}`} className="group flex min-w-0 flex-1 items-center gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-medium" aria-hidden>
                {nombre(c).charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 font-medium">
                  <span className="truncate">{nombre(c)}</span>
                  <ChevronRight size={16} strokeWidth={1.5} className="shrink-0 text-faint transition-colors group-hover:text-fg" />
                </span>
                <span className="block text-sm text-muted">
                  {c.stage ? `Etapa ${c.stage} de ${ETAPAS.length}, ${ETAPAS[c.stage - 1]}` : "Sin proyecto cargado"}
                  {" · "}
                  {acceso(c)}
                </span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <select
                value={c.subscription_status}
                onChange={(e) => setStatus(c.user_id, e.target.value)}
                aria-label={`Estado de ${nombre(c)}`}
                className="h-9 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-line-strong"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s} className="bg-ink text-fg">{LABEL[s]}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setBorrar(c)}
                aria-label={`Borrar ${nombre(c)}`}
                title="Borrar"
                className="flex size-9 items-center justify-center rounded-lg border border-line text-muted transition-colors hover:border-line-strong hover:text-rose-300"
              >
                <Trash2 size={16} strokeWidth={1.5} />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {borrar && <BorrarDialog c={borrar} onClose={() => setBorrar(null)} onDone={() => { setBorrar(null); load(); }} />}
    </div>
  );
}

function BorrarDialog({ c, onClose, onDone }: { c: Company; onClose: () => void; onDone: () => void }) {
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = nombre(c);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  async function borrar() {
    setBusy(true);
    setError(null);
    const r = await fetch("/api/admin/hub", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: c.user_id, confirm: texto.trim() }),
    }).catch(() => null);
    if (r?.ok) return onDone();
    const d = await r?.json().catch(() => null);
    setError(d?.error ?? "No sabemos si se borró. Recargá la página antes de repetir.");
    setBusy(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="borrar-t" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-line-strong bg-surface p-6">
        <h2 id="borrar-t" className="font-display text-lg font-medium">Borrar {name}</h2>
        <p className="mt-2 text-sm text-muted">
          Se borra su espacio del Hub: {c.stage ? "el proyecto, " : ""}
          {plural(c.documents, "documento", "documentos")}, {plural(c.credentials, "acceso guardado", "accesos guardados")} y {plural(c.members, "persona invitada", "personas invitadas")}. No se puede deshacer.
        </p>
        <p className="mt-2 text-sm text-muted">Su cuenta en Finanzas no se toca. Si solo querés que no entre, elegí Suspendida.</p>
        <label className="mt-5 block text-sm">
          Para confirmar, escribí <b className="font-medium">{name}</b>
          <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} className="mt-2 h-10 w-full rounded-lg border border-line-strong bg-ink px-3 text-sm outline-none focus:border-accent" />
        </label>
        {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-line px-4 text-sm hover:border-line-strong">Cancelar</button>
          <button type="button" disabled={busy || texto.trim() !== name} onClick={borrar} className="h-10 rounded-lg bg-rose-300 px-4 text-sm font-medium text-ink disabled:opacity-40">
            {busy ? "Borrando…" : "Borrar"}
          </button>
        </div>
      </div>
    </div>
  );
}
