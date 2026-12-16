"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatARS } from "@/lib/pricing";
import {
  type AccountWithBalance,
  type FinEntry,
  CATEGORY_LABEL,
  ACCOUNT_STATUS_LABEL,
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  labelOf,
} from "@/lib/finanzas";

const card = "rounded-2xl border border-line bg-surface/40 p-5";
const input =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-line-strong";
const btn =
  "rounded-lg border border-line bg-white/[0.06] px-3 py-2 text-sm font-medium hover:bg-white/[0.1] disabled:opacity-50";

type Summary = {
  comercial: { vendido: number; cobrado: number; porCobrar: number; cuentasActivas: number };
  periodo: {
    from: string;
    to: string;
    ingresos: number;
    egresos: number;
    resultado: number;
    ivaDebito: number;
    ivaCredito: number;
    ivaSaldo: number;
  };
};

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "pos" | "neg" }) {
  return (
    <div className={card}>
      <p className="text-xs text-faint">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${
          tone === "pos" ? "text-emerald-400" : tone === "neg" ? "text-rose-400" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export function FinanzasDashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [entries, setEntries] = useState<FinEntry[] | null>(null);
  const [accounts, setAccounts] = useState<AccountWithBalance[] | null>(null);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);

  const load = useCallback(async () => {
    const qs = range ? `?from=${range.from}&to=${range.to}` : "";
    const [s, e, a] = await Promise.all([
      fetch(`/api/admin/finanzas/summary${qs}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/admin/finanzas/entries${qs}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/admin/finanzas/accounts`).then((r) => (r.ok ? r.json() : null)),
    ]);
    if (s) {
      setSummary(s);
      if (!range) setRange({ from: s.periodo.from, to: s.periodo.to });
    }
    if (e) setEntries(e.entries);
    if (a) setAccounts(a.accounts);
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Finanzas</h1>
        <p className="mt-1 text-sm text-muted">
          Cuentas corrientes de clientes y contabilidad de la empresa.
        </p>
      </div>

      {/* KPIs comerciales */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Vendido" value={formatARS(summary?.comercial.vendido ?? 0)} />
        <Kpi label="Cobrado" value={formatARS(summary?.comercial.cobrado ?? 0)} tone="pos" />
        <Kpi label="Por cobrar" value={formatARS(summary?.comercial.porCobrar ?? 0)} tone="neg" />
        <Kpi
          label="Cuentas activas"
          value={String(summary?.comercial.cuentasActivas ?? 0)}
        />
      </div>

      {/* Pauta (Meta) */}
      <PautaMetaCard />

      {/* Cuentas corrientes */}
      <CuentasSection accounts={accounts} onChange={load} />

      {/* Libro: período + P&L */}
      <LibroSection
        summary={summary}
        entries={entries}
        range={range}
        setRange={setRange}
        onChange={load}
      />
    </div>
  );
}

// ---------------- Pauta (Meta Ads) ----------------
type Spend = { ready: boolean; spend: number; currency: string | null; account: string | null; error?: string };

function PautaMetaCard() {
  const [life, setLife] = useState<Spend | null>(null);
  const [month, setMonth] = useState<Spend | null>(null);

  useEffect(() => {
    fetch("/api/admin/finanzas/meta-ads?scope=lifetime").then((r) => (r.ok ? r.json() : null)).then(setLife).catch(() => {});
    fetch("/api/admin/finanzas/meta-ads").then((r) => (r.ok ? r.json() : null)).then(setMonth).catch(() => {});
  }, []);

  const ready = life?.ready || month?.ready;
  const cur = life?.currency || month?.currency;
  const fmt = (n: number) => (cur && cur !== "ARS" ? `${cur} ${n.toLocaleString("es-AR")}` : formatARS(n));

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">Pauta (Meta)</h2>
        {life?.account && <span className="text-xs text-faint">{life.account}{cur ? ` · ${cur}` : ""}</span>}
      </div>

      {!ready ? (
        <div className={`mt-3 ${card}`}>
          <p className="text-sm text-muted">
            Conectá la cuenta publicitaria de Meta para ver el <strong>gasto real de pauta</strong> acá y en el
            KPI “Invertido (pauta)” de Leads.
          </p>
          <p className="mt-2 text-xs text-faint">
            Falta configurar <code>META_AD_ACCOUNT_ID</code> y <code>META_ADS_ACCESS_TOKEN</code> (token con
            permiso <code>ads_read</code>) en Vercel.
          </p>
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Kpi label="Invertido — este mes" value={fmt(month?.spend ?? 0)} tone="neg" />
          <Kpi label="Invertido — histórico" value={fmt(life?.spend ?? 0)} tone="neg" />
          {(life?.error || month?.error) && (
            <p className="text-xs text-rose-400 sm:col-span-2">Meta API: {life?.error || month?.error}</p>
          )}
        </div>
      )}
    </section>
  );
}

// ---------------- Cuentas corrientes ----------------
function CuentasSection({
  accounts,
  onChange,
}: {
  accounts: AccountWithBalance[] | null;
  onChange: () => void;
}) {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [total, setTotal] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    const r = await fetch("/api/admin/finanzas/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, contact, total_ars: Number(total) || 0 }),
    });
    setBusy(false);
    if (r.ok) {
      setName("");
      setContact("");
      setTotal("");
      setOpen(false);
      onChange();
    }
  }

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">Cuentas corrientes</h2>
        <button className={btn} onClick={() => setOpen((v) => !v)}>
          {open ? "Cancelar" : "+ Nueva cuenta"}
        </button>
      </div>

      {open && (
        <div className={`mt-3 grid gap-3 ${card} sm:grid-cols-[2fr_1.4fr_1fr_auto]`}>
          <input className={input} placeholder="Cliente / empresa" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={input} placeholder="Contacto (WhatsApp/email)" value={contact} onChange={(e) => setContact(e.target.value)} />
          <input className={input} type="number" placeholder="Precio total (ARS)" value={total} onChange={(e) => setTotal(e.target.value)} />
          <button className={btn} onClick={create} disabled={busy}>
            Crear
          </button>
        </div>
      )}

      <div className="mt-3 space-y-2">
        {accounts === null && <p className="text-sm text-faint">Cargando…</p>}
        {accounts?.length === 0 && <p className="text-sm text-faint">Todavía no hay cuentas.</p>}
        {accounts?.map((a) => (
          <Link
            key={a.id}
            href={`/admin/finanzas/${a.id}`}
            className={`grid grid-cols-2 items-center gap-3 ${card} transition-colors hover:border-line-strong md:grid-cols-[2fr_1fr_1fr_1fr_auto]`}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{a.name}</p>
              <p className="truncate text-xs text-faint">{a.contact || "—"}</p>
            </div>
            <Num label="Total" value={a.total_ars} />
            <Num label="Cobrado" value={a.paid_ars} tone="pos" />
            <Num label="Saldo" value={a.balance_ars} tone={a.balance_ars > 0 ? "neg" : undefined} />
            <span className="justify-self-end rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">
              {ACCOUNT_STATUS_LABEL[a.status]}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Num({ label, value, tone }: { label: string; value: number; tone?: "pos" | "neg" }) {
  return (
    <div className="text-sm tabular-nums">
      <span className="block text-[11px] text-faint">{label}</span>
      <span className={tone === "pos" ? "text-emerald-400" : tone === "neg" ? "text-rose-400" : ""}>
        {formatARS(value)}
      </span>
    </div>
  );
}

// ---------------- Libro (ingresos/egresos) ----------------
function LibroSection({
  summary,
  entries,
  range,
  setRange,
  onChange,
}: {
  summary: Summary | null;
  entries: FinEntry[] | null;
  range: { from: string; to: string } | null;
  setRange: (r: { from: string; to: string }) => void;
  onChange: () => void;
}) {
  const [direction, setDirection] = useState<"ingreso" | "egreso">("egreso");
  const [category, setCategory] = useState("otros");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [iva, setIva] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);

  const cats = direction === "ingreso" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  async function add() {
    if (!amount || busy) return;
    setBusy(true);
    const r = await fetch("/api/admin/finanzas/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction,
        category,
        description,
        amount_ars: Number(amount) || 0,
        iva_ars: Number(iva) || 0,
        occurred_at: date || undefined,
      }),
    });
    setBusy(false);
    if (r.ok) {
      setDescription("");
      setAmount("");
      setIva("");
      onChange();
    }
  }

  async function remove(id: string) {
    await fetch(`/api/admin/finanzas/entries?id=${id}`, { method: "DELETE" });
    onChange();
  }

  const p = summary?.periodo;
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">Libro — ingresos y egresos</h2>
        {range && (
          <div className="flex items-center gap-2 text-xs">
            <input
              className={`${input} w-auto py-1.5`}
              type="date"
              value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
            />
            <span className="text-faint">→</span>
            <input
              className={`${input} w-auto py-1.5`}
              type="date"
              value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
            />
          </div>
        )}
      </div>

      {/* P&L del período */}
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Kpi label="Ingresos" value={formatARS(p?.ingresos ?? 0)} tone="pos" />
        <Kpi label="Egresos" value={formatARS(p?.egresos ?? 0)} tone="neg" />
        <Kpi
          label="Resultado"
          value={formatARS(p?.resultado ?? 0)}
          tone={(p?.resultado ?? 0) >= 0 ? "pos" : "neg"}
        />
        <Kpi label="IVA (débito − crédito)" value={formatARS(p?.ivaSaldo ?? 0)} />
      </div>

      {/* Nuevo movimiento */}
      <div className={`mt-4 grid gap-3 ${card} lg:grid-cols-[auto_1fr_1.4fr_1fr_1fr_auto_auto]`}>
        <select className={input} value={direction} onChange={(e) => { setDirection(e.target.value as "ingreso" | "egreso"); setCategory(e.target.value === "ingreso" ? "otro_ingreso" : "otros"); }}>
          <option value="egreso">Egreso</option>
          <option value="ingreso">Ingreso</option>
        </select>
        <select className={input} value={category} onChange={(e) => setCategory(e.target.value)}>
          {cats.map((c) => (
            <option key={c} value={c}>{labelOf(CATEGORY_LABEL, c)}</option>
          ))}
        </select>
        <input className={input} placeholder="Descripción" value={description} onChange={(e) => setDescription(e.target.value)} />
        <input className={input} type="number" placeholder="Neto (ARS)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className={input} type="number" placeholder="IVA (ARS)" value={iva} onChange={(e) => setIva(e.target.value)} />
        <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button className={btn} onClick={add} disabled={busy}>Agregar</button>
      </div>

      {/* Lista */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface/60 text-left text-xs text-faint">
            <tr>
              <th className="px-4 py-2 font-medium">Fecha</th>
              <th className="px-4 py-2 font-medium">Categoría</th>
              <th className="px-4 py-2 font-medium">Detalle</th>
              <th className="px-4 py-2 text-right font-medium">Neto</th>
              <th className="px-4 py-2 text-right font-medium">IVA</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {entries?.length === 0 && (
              <tr><td className="px-4 py-3 text-faint" colSpan={6}>Sin movimientos en el período.</td></tr>
            )}
            {entries?.map((e) => (
              <tr key={e.id} className="border-t border-line">
                <td className="px-4 py-2 tabular-nums text-muted">{e.occurred_at}</td>
                <td className="px-4 py-2">
                  <span className={`mr-2 inline-block h-2 w-2 rounded-full ${e.direction === "ingreso" ? "bg-emerald-400" : "bg-rose-400"}`} />
                  {labelOf(CATEGORY_LABEL, e.category)}
                </td>
                <td className="px-4 py-2 text-muted">{e.description || "—"}</td>
                <td className={`px-4 py-2 text-right tabular-nums ${e.direction === "ingreso" ? "text-emerald-400" : "text-rose-400"}`}>
                  {e.direction === "ingreso" ? "+" : "−"}{formatARS(e.amount_ars)}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-faint">{e.iva_ars ? formatARS(e.iva_ars) : "—"}</td>
                <td className="px-4 py-2 text-right">
                  {!e.payment_id && (
                    <button className="text-xs text-faint hover:text-rose-400" onClick={() => remove(e.id)}>Borrar</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
