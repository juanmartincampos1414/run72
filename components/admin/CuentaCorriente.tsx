"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { HubAccesoAdmin, HubProyectoAdmin } from "./HubProyectoAdmin";
import { formatARS } from "@/lib/pricing";
import {
  type AccountWithBalance,
  type AccountPayment,
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_LABEL,
  TAX_LABEL,
  TAX_MODES,
  KIND_LABEL,
  METHOD_LABEL,
  PAYMENT_KINDS,
  PAYMENT_METHODS,
} from "@/lib/finanzas";

const card = "rounded-2xl border border-line bg-surface/40 p-5";
const input =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-line-strong";
const btn =
  "rounded-lg border border-line bg-white/[0.06] px-3 py-2 text-sm font-medium hover:bg-white/[0.1] disabled:opacity-50";

type Lead = { id: string; name: string | null; slug: string | null };

export function CuentaCorriente({ accountId }: { accountId: string }) {
  const [account, setAccount] = useState<AccountWithBalance | null>(null);
  const [lead, setLead] = useState<Lead | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/finanzas/accounts/${accountId}`);
    if (r.status === 404) return setNotFound(true);
    if (r.ok) {
      const j = await r.json();
      setAccount(j.account);
      setLead(j.lead);
    }
  }, [accountId]);

  useEffect(() => {
    load();
  }, [load]);

  if (notFound) return <p className="text-sm text-faint">Cuenta no encontrada.</p>;
  if (!account) return <p className="text-sm text-faint">Cargando…</p>;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/finanzas" className="text-xs text-faint hover:text-fg">
          ← Finanzas
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight">{account.name}</h1>
          <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">
            {ACCOUNT_STATUS_LABEL[account.status]} · {TAX_LABEL[account.tax_mode]}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted">
          {account.contact || "Sin contacto"}
          {lead && (
            <>
              {" · "}
              <Link href={`/admin/leads/${lead.id}`} className="underline hover:text-fg">
                ver lead
              </Link>
            </>
          )}
        </p>
        {account.notes && <p className="mt-2 max-w-2xl text-sm text-faint">{account.notes}</p>}
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total acordado" value={formatARS(account.total_ars)} />
        <Kpi label="Cobrado" value={formatARS(account.paid_ars)} tone="pos" />
        <Kpi label="Saldo" value={formatARS(account.balance_ars)} tone={account.balance_ars > 0 ? "neg" : undefined} />
      </div>

      <PaymentsSection account={account} onChange={load} />

      <EditSection account={account} onChange={load} />

      <CredContractPanel account={account} onChange={load} />
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "pos" | "neg" }) {
  return (
    <div className={card}>
      <p className="text-xs text-faint">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "pos" ? "text-emerald-400" : tone === "neg" ? "text-rose-400" : ""}`}>
        {value}
      </p>
    </div>
  );
}

// ---------------- Pagos ----------------
function PaymentsSection({ account, onChange }: { account: AccountWithBalance; onChange: () => void }) {
  const [kind, setKind] = useState("saldo");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("mercadopago");
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const payments: AccountPayment[] = account.payments ?? [];

  async function add() {
    if (!amount || busy) return;
    setBusy(true);
    const r = await fetch(`/api/admin/finanzas/accounts/${account.id}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, amount_ars: Number(amount) || 0, method, paid_at: date || undefined, reference }),
    });
    setBusy(false);
    if (r.ok) {
      setAmount("");
      setReference("");
      onChange();
    }
  }

  async function remove(id: string) {
    await fetch(`/api/admin/finanzas/accounts/${account.id}/payments?paymentId=${id}`, { method: "DELETE" });
    onChange();
  }

  return (
    <section>
      <h2 className="font-display text-lg font-semibold">Cobros</h2>

      <div className={`mt-3 grid gap-3 ${card} lg:grid-cols-[auto_1fr_auto_1fr_1.2fr_auto]`}>
        <select className={input} value={kind} onChange={(e) => setKind(e.target.value)}>
          {PAYMENT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <input className={input} type="number" placeholder="Monto (ARS)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select className={input} value={method} onChange={(e) => setMethod(e.target.value)}>
          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
        </select>
        <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <input className={input} placeholder="Referencia / nº operación" value={reference} onChange={(e) => setReference(e.target.value)} />
        <button className={btn} onClick={add} disabled={busy}>Registrar</button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface/60 text-left text-xs text-faint">
            <tr>
              <th className="px-4 py-2 font-medium">Fecha</th>
              <th className="px-4 py-2 font-medium">Tipo</th>
              <th className="px-4 py-2 font-medium">Método</th>
              <th className="px-4 py-2 font-medium">Referencia</th>
              <th className="px-4 py-2 text-right font-medium">Monto</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 && (
              <tr><td className="px-4 py-3 text-faint" colSpan={6}>Sin cobros registrados.</td></tr>
            )}
            {payments.map((p) => (
              <tr key={p.id} className="border-t border-line">
                <td className="px-4 py-2 tabular-nums text-muted">{p.paid_at}</td>
                <td className="px-4 py-2">{KIND_LABEL[p.kind]}</td>
                <td className="px-4 py-2 text-muted">{METHOD_LABEL[p.method]}</td>
                <td className="px-4 py-2 text-faint">{p.reference || "—"}</td>
                <td className="px-4 py-2 text-right tabular-nums text-emerald-400">+{formatARS(p.amount_ars)}</td>
                <td className="px-4 py-2 text-right">
                  <button className="text-xs text-faint hover:text-rose-400" onClick={() => remove(p.id)}>Borrar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------- Editar ----------------
function EditSection({ account, onChange }: { account: AccountWithBalance; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [total, setTotal] = useState(String(account.total_ars));
  const [status, setStatus] = useState(account.status);
  const [taxMode, setTaxMode] = useState(account.tax_mode);
  const [notes, setNotes] = useState(account.notes ?? "");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const r = await fetch(`/api/admin/finanzas/accounts/${account.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ total_ars: Number(total) || 0, status, tax_mode: taxMode, notes }),
    });
    setBusy(false);
    if (r.ok) {
      setOpen(false);
      onChange();
    }
  }

  return (
    <section>
      <button className={btn} onClick={() => setOpen((v) => !v)}>
        {open ? "Cancelar" : "Editar cuenta"}
      </button>
      {open && (
        <div className={`mt-3 grid gap-3 ${card} sm:grid-cols-2`}>
          <label className="text-xs text-faint">
            Total (ARS)
            <input className={`${input} mt-1`} type="number" value={total} onChange={(e) => setTotal(e.target.value)} />
          </label>
          <label className="text-xs text-faint">
            Estado
            <select className={`${input} mt-1`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              {ACCOUNT_STATUSES.map((s) => <option key={s} value={s}>{ACCOUNT_STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <label className="text-xs text-faint">
            IVA
            <select className={`${input} mt-1`} value={taxMode} onChange={(e) => setTaxMode(e.target.value as typeof taxMode)}>
              {TAX_MODES.map((t) => <option key={t} value={t}>{TAX_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="text-xs text-faint sm:col-span-2">
            Notas
            <textarea className={`${input} mt-1`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div>
            <button className={btn} onClick={save} disabled={busy}>Guardar</button>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------- Credenciales & Contrato (Hub) ----------------
const HUB_FOLDERS = ["Contratos", "Facturas", "Marca", "Legal", "Impuestos", "General"];

function CredContractPanel({ account, onChange }: { account: AccountWithBalance; onChange: () => void }) {
  const [busy, setBusy] = useState(false);

  async function createHub() {
    setBusy(true);
    await fetch(`/api/admin/finanzas/accounts/${account.id}/hub`, { method: "POST" });
    setBusy(false);
    onChange();
  }

  if (!account.hub_user_id) {
    return (
      <section>
        <h2 className="font-display text-lg font-semibold">Credenciales & Contrato</h2>
        <div className={`mt-3 ${card}`}>
          <p className="text-sm text-muted">
            Las credenciales del proyecto y el contrato se guardan cifrados en un espacio de{" "}
            <strong>Business Hub</strong> del cliente. Interno por ahora (sin login del cliente); cuando
            quieras, se activa el acceso y los ve en su portal.
          </p>
          <button className={`${btn} mt-3`} onClick={createHub} disabled={busy}>
            {busy ? "Creando…" : "Crear espacio en el Hub"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <h2 className="font-display text-lg font-semibold">Business Hub del cliente</h2>
      <HubProyectoAdmin userId={account.hub_user_id} />
      <HubAccesoAdmin userId={account.hub_user_id} />
      <CredentialsManager userId={account.hub_user_id} />
      <DocumentsManager userId={account.hub_user_id} />
      <p className="text-xs text-faint">
        Guardado en el Business Hub del cliente (credenciales cifradas). El cliente ve solo lo que marques como visible y solo si su acceso está activo.
      </p>
    </section>
  );
}

// ---------------- Credenciales ----------------
type CredItem = {
  id: string;
  service_name: string;
  username: string | null;
  email: string | null;
  url: string | null;
  updated_at: string;
  hasPassword: boolean;
  hasNotes: boolean;
};

export function CredentialsManager({ userId }: { userId: string }) {
  const [items, setItems] = useState<CredItem[]>([]);
  const [vaultReady, setVaultReady] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ service_name: "", username: "", email: "", url: "", password: "", notes: "" });
  const [revealed, setRevealed] = useState<Record<string, { password: string | null; notes: string | null }>>({});

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/hub/${userId}/credentials`);
    if (r.ok) {
      const j = await r.json();
      setItems(j.credentials ?? []);
      setVaultReady(j.vaultReady !== false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function add() {
    if (!form.service_name.trim() || busy) return;
    setBusy(true);
    const r = await fetch(`/api/admin/hub/${userId}/credentials`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setBusy(false);
    if (r.ok) {
      setForm({ service_name: "", username: "", email: "", url: "", password: "", notes: "" });
      setOpen(false);
      load();
    }
  }

  async function reveal(id: string) {
    if (revealed[id]) {
      setRevealed((r) => {
        const n = { ...r };
        delete n[id];
        return n;
      });
      return;
    }
    const r = await fetch(`/api/admin/hub/${userId}/credentials/reveal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (r.ok) {
      const j = await r.json();
      setRevealed((s) => ({ ...s, [id]: j }));
    }
  }

  async function remove(id: string) {
    await fetch(`/api/admin/hub/${userId}/credentials?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-muted">Credenciales del proyecto</h3>
        <button className={btn} onClick={() => setOpen((v) => !v)} disabled={!vaultReady}>
          {open ? "Cancelar" : "+ Credencial"}
        </button>
      </div>
      {!vaultReady && <p className="mt-2 text-xs text-rose-400">La bóveda no está configurada (falta HUB_VAULT_KEY).</p>}

      {open && (
        <div className={`mt-3 grid gap-3 ${card} sm:grid-cols-2`}>
          <input className={input} placeholder="Servicio (ej. Vercel — hosting)" value={form.service_name} onChange={(e) => setForm({ ...form, service_name: e.target.value })} />
          <input className={input} placeholder="URL" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <input className={input} placeholder="Usuario" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <input className={input} placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className={input} type="text" placeholder="Contraseña / token" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <input className={input} placeholder="Notas (se cifran)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="sm:col-span-2">
            <button className={btn} onClick={add} disabled={busy}>Guardar credencial</button>
          </div>
        </div>
      )}

      <div className="mt-3 space-y-2">
        {items.length === 0 && <p className="text-sm text-faint">Sin credenciales todavía.</p>}
        {items.map((c) => (
          <div key={c.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">{c.service_name}</p>
                <p className="text-xs text-faint">
                  {[c.username, c.email].filter(Boolean).join(" · ") || "—"}
                  {c.url && (
                    <>
                      {" · "}
                      <a href={c.url} target="_blank" rel="noreferrer" className="underline hover:text-fg">{c.url}</a>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {(c.hasPassword || c.hasNotes) && (
                  <button className="text-xs text-faint hover:text-fg" onClick={() => reveal(c.id)}>
                    {revealed[c.id] ? "Ocultar" : "Revelar"}
                  </button>
                )}
                <button className="text-xs text-faint hover:text-rose-400" onClick={() => remove(c.id)}>Borrar</button>
              </div>
            </div>
            {!c.hasPassword && <p className="mt-1 text-xs text-amber-400/80">Sin contraseña cargada (pendiente de provisionar)</p>}
            {revealed[c.id] && (
              <div className="mt-2 rounded-lg border border-line bg-black/30 p-3 text-xs">
                {revealed[c.id].password && <p className="font-mono break-all">🔑 {revealed[c.id].password}</p>}
                {revealed[c.id].notes && <p className="mt-1 whitespace-pre-wrap text-muted">{revealed[c.id].notes}</p>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- Documentos / Contrato ----------------
type DocItem = { id: string; name: string; type: string | null; size: number; folder: string; created_at: string; url: string | null };

export function DocumentsManager({ userId }: { userId: string }) {
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [folder, setFolder] = useState("Contratos");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/hub/${userId}/documents`);
    if (r.ok) setDocs((await r.json()).documents ?? []);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(file: File) {
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", folder);
    const r = await fetch(`/api/admin/hub/${userId}/documents`, { method: "POST", body: fd });
    setBusy(false);
    if (r.ok) load();
    else alert((await r.json().catch(() => ({}))).error ?? "No se pudo subir.");
  }

  async function remove(id: string) {
    await fetch(`/api/admin/hub/${userId}/documents?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-muted">Documentos & Contrato</h3>
      <div className={`mt-3 flex flex-wrap items-center gap-3 ${card}`}>
        <select className={`${input} w-auto`} value={folder} onChange={(e) => setFolder(e.target.value)}>
          {HUB_FOLDERS.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <label className={`${btn} cursor-pointer`}>
          {busy ? "Subiendo…" : "Subir documento"}
          <input
            type="file"
            className="hidden"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
        </label>
        <span className="text-xs text-faint">PDF, DOCX, XLSX, PNG, JPG · máx 20MB</span>
      </div>

      <div className="mt-3 space-y-2">
        {docs.length === 0 && <p className="text-sm text-faint">Sin documentos todavía.</p>}
        {docs.map((d) => (
          <div key={d.id} className="flex items-center justify-between rounded-lg border border-line bg-surface/40 px-4 py-2">
            <div>
              <p className="text-sm">
                {d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="underline hover:text-fg">{d.name}</a> : d.name}
              </p>
              <p className="text-xs text-faint">{d.folder} · {(d.size / 1024).toFixed(0)} KB</p>
            </div>
            <button className="text-xs text-faint hover:text-rose-400" onClick={() => remove(d.id)}>Borrar</button>
          </div>
        ))}
      </div>
    </div>
  );
}
