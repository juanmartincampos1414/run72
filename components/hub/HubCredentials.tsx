"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Eye, EyeOff, KeyRound, Plus, StickyNote, Trash2, X } from "lucide-react";
import { HubShell } from "./HubShell";

type Cred = {
  id: string;
  service_name: string;
  username: string | null;
  email: string | null;
  url: string | null;
  hasPassword: boolean;
  hasNotes: boolean;
};

const empty = { service_name: "", username: "", email: "", url: "", password: "", notes: "" };

export function HubCredentials() {
  const [creds, setCreds] = useState<Cred[]>([]);
  const [vaultReady, setVaultReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ ...empty });
  const [error, setError] = useState<string | null>(null);
  const [reveal, setReveal] = useState<{ id: string } | null>(null);
  const [revealed, setRevealed] = useState<Record<string, { password: string; notes: string }>>({});

  async function load() {
    try {
      const d = await (await fetch("/api/hub/credentials")).json();
      setCreds(d.credentials ?? []);
      setVaultReady(d.vaultReady !== false);
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function create() {
    setError(null);
    if (!draft.service_name.trim()) {
      setError("Falta el nombre del servicio.");
      return;
    }
    const res = await fetch("/api/hub/credentials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error ?? "No se pudo guardar.");
      return;
    }
    setDraft({ ...empty });
    setAdding(false);
    load();
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar esta credencial?")) return;
    setCreds((c) => c.filter((x) => x.id !== id));
    setRevealed((r) => {
      const n = { ...r };
      delete n[id];
      return n;
    });
    await fetch(`/api/hub/credentials?id=${id}`, { method: "DELETE" }).catch(() => {});
  }

  return (
    <HubShell>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-[28px] font-medium tracking-tight md:text-[36px]">Accesos</h1>
            <p className="mt-2 max-w-2xl text-[15px] text-muted">
              Usuarios y contraseñas de los servicios de tu negocio. Se guardan cifradas y para verlas te pedimos tu contraseña
            </p>
          </div>
          {vaultReady && (
            <button
              onClick={() => setAdding((v) => !v)}
              className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-opacity ${adding ? "border border-line-strong text-fg hover:bg-surface" : "bg-fg text-ink hover:opacity-90"}`}
            >
              {adding ? <><X size={16} strokeWidth={1.5} /> Cancelar</> : <><Plus size={16} strokeWidth={1.5} /> Agregar acceso</>}
            </button>
          )}
        </header>

        {!vaultReady && (
          <p className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
            Esta sección todavía no está habilitada. Avisanos y la activamos.
          </p>
        )}

        {adding && (
          <div className="grid gap-4 rounded-2xl border border-line-strong bg-surface p-5 sm:grid-cols-2 md:p-6">
            <Field label="Servicio" v={draft.service_name} on={(v) => setDraft({ ...draft, service_name: v })} ph="Mercado Pago" />
            <Field label="Usuario" v={draft.username} on={(v) => setDraft({ ...draft, username: v })} />
            <Field label="Email" v={draft.email} on={(v) => setDraft({ ...draft, email: v })} />
            <Field label="Dirección web" v={draft.url} on={(v) => setDraft({ ...draft, url: v })} ph="https://" />
            <Field label="Contraseña" v={draft.password} on={(v) => setDraft({ ...draft, password: v })} type="password" />
            <Field label="Notas" v={draft.notes} on={(v) => setDraft({ ...draft, notes: v })} />
            {error && <p className="text-sm text-red-300 sm:col-span-2">{error}</p>}
            <div className="sm:col-span-2">
              <button onClick={create} className="h-10 rounded-lg bg-fg px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90">
                Guardar acceso
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <p className="py-16 text-center text-sm text-faint">Cargando…</p>
        ) : creds.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-muted"><KeyRound size={20} strokeWidth={1.5} /></span>
            <p className="mt-4 text-[15px]">Todavía no hay accesos guardados</p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {creds.map((c) => {
              const shown = revealed[c.id];
              return (
                <li key={c.id} className="flex flex-col rounded-xl border border-line bg-surface p-5">
                  <div className="flex items-start gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-medium ring-1 ring-line" aria-hidden>
                      {c.service_name.trim().charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium leading-snug">{c.service_name}</p>
                      <p className="mt-0.5 truncate text-sm text-muted">{[c.username, c.email].filter(Boolean).join(" · ") || "Sin usuario cargado"}</p>
                      {c.url && (
                        <a href={/^https?:/.test(c.url) ? c.url : `https://${c.url}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-xs text-faint hover:text-fg">
                          {c.url.replace(/^https?:\/\//, "")} <ArrowUpRight size={12} strokeWidth={1.5} />
                        </a>
                      )}
                    </div>
                    <button onClick={() => remove(c.id)} aria-label={`Eliminar ${c.service_name}`} className="-mr-2 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-red-300">
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                  </div>
                  {c.hasPassword && (
                  <div className="mt-4 flex h-10 items-center justify-between gap-3 rounded-lg bg-ink px-3 ring-1 ring-line">
                    <span className="truncate font-mono text-sm">{shown ? shown.password || "—" : "••••••••••"}</span>
                    {(shown ? (
                        <button onClick={() => setRevealed((r) => { const n = { ...r }; delete n[c.id]; return n; })} aria-label="Ocultar" className="text-muted hover:text-fg">
                          <EyeOff size={16} strokeWidth={1.5} />
                        </button>
                      ) : (
                        <button onClick={() => setReveal({ id: c.id })} aria-label="Mostrar contraseña" className="text-muted hover:text-fg">
                          <Eye size={16} strokeWidth={1.5} />
                        </button>
                      ))}
                  </div>
                  )}
                  {shown?.notes && <p className="mt-3 flex gap-2 text-sm text-muted"><StickyNote size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" />{shown.notes}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {reveal && (
        <RevealModal
          onClose={() => setReveal(null)}
          onReveal={(data) => {
            setRevealed((r) => ({ ...r, [reveal.id]: data }));
            setReveal(null);
          }}
          id={reveal.id}
        />
      )}
    </HubShell>
  );
}

function RevealModal({
  id,
  onReveal,
  onClose,
}: {
  id: string;
  onReveal: (d: { password: string; notes: string }) => void;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/hub/credentials/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, password }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "No se pudo verificar.");
      onReveal({ password: d.password ?? "", notes: d.notes ?? "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-line-strong bg-surface p-6"
      >
        <p className="font-display text-lg font-medium tracking-tight">Confirmá que sos vos</p>
        <p className="mt-1 text-sm text-muted">Escribí la contraseña de tu cuenta para ver este acceso.</p>
        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Tu contraseña"
          className="mt-4 h-11 w-full rounded-lg border border-line-strong bg-ink px-3 text-sm outline-none focus:border-accent"
        />
        {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
        <button
          onClick={submit}
          disabled={busy || !password}
          className="mt-4 h-11 w-full rounded-lg bg-fg text-sm font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Verificando…" : "Ver acceso"}
        </button>
      </motion.div>
    </div>
  );
}

function Field({
  label,
  v,
  on,
  ph,
  type,
}: {
  label: string;
  v: string;
  on: (v: string) => void;
  ph?: string;
  type?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">{label}</span>
      <input
        type={type ?? "text"}
        value={v}
        placeholder={ph}
        onChange={(e) => on(e.target.value)}
        className="h-10 rounded-lg border border-line-strong bg-ink px-3 text-sm outline-none focus:border-accent"
      />
    </label>
  );
}
