"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Copy, Mail, PenLine, Plus, Send } from "lucide-react";
import { AcuerdoPapel } from "@/components/firma/AcuerdoPapel";
import { armarAcuerdo, CAMPOS, errorDe, faltantes, GRUPOS, normalizar, seUsa, type CampoDef, type Contenido, type Datos } from "@/lib/legal/acuerdo";
import { btnBorrar, btnPrincipal, btnSec, campo, Ventana } from "./HubUi";

type Firmante = { id: string; party: string; name: string; email: string; opened_at: string | null; signed_at: string | null };
type Acuerdo = {
  id: string; title: string; fields: Datos; rev: number; status: "borrador" | "enviado" | "firmado" | "anulado"; contenido: Contenido | null; sha: string | null;
  sent_at: string | null; signed_at: string | null; void_reason: string | null; created_at: string;
  firmantes: Firmante[]; eventos: { seq: number; type: string; at: string; firmante: string | null }[];
};
type Accion = (b: Record<string, unknown>) => Promise<{ ok: boolean; link?: string; id?: string }>;

const cuando = (iso: string) => new Date(iso).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const EVENTO: Record<string, string> = { enviado: "Enviado a firmar", abierto: "abrió el acuerdo", codigo_enviado: "pidió el código", firmado: "firmó", completo: "Firmaron todos", documento_final: "Se guardó el documento firmado", anulado: "Anulado" };

function Estado({ a }: { a: Acuerdo }) {
  const firmaron = a.firmantes.filter((f) => f.signed_at).length;
  const falta = a.status === "borrador" ? faltantes(normalizar(a.fields)).length : 0;
  const [punto, texto] =
    a.status === "firmado" ? ["bg-emerald-400", `Firmado por todos el ${cuando(a.signed_at!)}`]
    : a.status === "anulado" ? ["bg-faint", "Anulado"]
    : a.status === "enviado" ? ["bg-accent", firmaron === 0 ? "Esperando firmas" : `Firmaron ${firmaron} de ${a.firmantes.length}`]
    : falta ? ["bg-amber-300", falta === 1 ? "Falta 1 dato" : `Faltan ${falta} datos`] : ["bg-amber-300", "Listo para mandar a firmar"];
  return <span className="inline-flex items-center gap-2 text-sm text-muted"><span className={`size-2 rounded-full ${punto}`} aria-hidden /> {texto}</span>;
}

/** Acuerdos de una empresa, del lado de RUN: completar datos, mandar a firmar y seguir las firmas. */
export function AcuerdosManager({ userId }: { userId: string }) {
  const [items, setItems] = useState<Acuerdo[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const base = `/api/admin/hub/${userId}/agreements`;

  useEffect(() => {
    fetch(base)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setItems(j.acuerdos))
      .catch(() => setError("No se pudo cargar. Recargá la página."));
  }, [base]);

  const accion: Accion = useCallback(async (b) => {
    setBusy(true);
    setError(null);
    const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      setError(j?.error ?? "No sabemos si se guardó. Recargá la página antes de repetir.");
      return { ok: false };
    }
    if (j.acuerdos) setItems(j.acuerdos);
    return { ok: true, link: j.link, id: j.id };
  }, [base]);

  const crear = async (copiaDe?: string) => {
    const r = await accion({ action: "create", id: copiaDe });
    if (r.ok && r.id) setAbierto(r.id);
  };
  const a = items?.find((x) => x.id === abierto);

  return (
    <div>
      {a ? (
        <>
          <button onClick={() => { setAbierto(null); setError(null); }} className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft size={16} strokeWidth={1.5} /> Todos los acuerdos</button>
          {error && <p role="alert" className="mb-4 text-sm text-rose-300">{error}</p>}
          {a.status === "borrador"
            ? <Editor key={a.id} a={a} base={base} accion={accion} busy={busy} onBorrado={() => setAbierto(null)} />
            : <Seguimiento key={a.id} a={a} base={base} accion={accion} busy={busy} onCopia={() => crear(a.id)} />}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Completás los datos, sale el acuerdo armado y lo firman todos por internet</p>
            <button className={btnPrincipal} disabled={busy || !items} onClick={() => crear()}><Plus size={16} strokeWidth={1.5} /> Nuevo acuerdo</button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
          <ul className="mt-5 grid gap-3">
            {items?.length === 0 && <li className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">Todavía no hay acuerdos con esta empresa.</li>}
            {items?.map((x) => (
              <li key={x.id}>
                <button onClick={() => setAbierto(x.id)} className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl border border-line bg-surface p-5 text-left transition-colors hover:border-line-strong">
                  <span>
                    <span className="block text-[15px] font-medium">{x.title}</span>
                    <span className="mt-1 block text-xs text-faint">Creado el {cuando(x.created_at)}</span>
                  </span>
                  <Estado a={x} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Editor({ a, base, accion, busy, onBorrado }: { a: Acuerdo; base: string; accion: Accion; busy: boolean; onBorrado: () => void }) {
  const [d, setD] = useState<Datos>(a.fields);
  const [title, setTitle] = useState(a.title);
  const [confirmar, setConfirmar] = useState(false);
  const limpio = useMemo(() => normalizar(d), [d]);
  const falta = useMemo(() => faltantes(limpio), [limpio]);
  const contenido = useMemo(() => armarAcuerdo(limpio), [limpio]);
  const cambio = title !== a.title || JSON.stringify(limpio) !== JSON.stringify(normalizar(a.fields));
  const cerrar = useCallback(() => setConfirmar(false), []);

  useEffect(() => {
    if (!cambio) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [cambio]);

  const ir = (k: string) => {
    const el = document.getElementById(`ac-${k}`);
    el?.scrollIntoView({ block: "center" });
    el?.focus({ preventScroll: true });
  };
  const guardar = () => accion({ action: "save", id: a.id, rev: a.rev, title, fields: d });

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="min-w-0">
        <section aria-live="polite" className="rounded-xl border border-line bg-surface p-5">
          {falta.length > 0 ? (
            <>
              <h2 className="text-[15px] font-medium">{falta.length === 1 ? "Falta 1 dato" : `Faltan ${falta.length} datos`} para poder firmarlo</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {falta.map((f) => (
                  <li key={f.k}>
                    <button type="button" onClick={() => ir(f.k)} className="rounded-lg border border-amber-300/40 px-2.5 py-1.5 text-left text-xs text-amber-200 transition-colors hover:bg-surface-2">
                      {f.label}<span className="text-faint"> · {f.grupo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <h2 className="flex items-center gap-2 text-[15px] font-medium"><Check size={16} strokeWidth={1.5} className="text-emerald-400" /> Está completo. Leelo una vez más antes de mandarlo</h2>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button className={cambio ? btnPrincipal : btnSec} disabled={busy || !cambio || !title.trim()} onClick={guardar}>{busy ? "Guardando…" : cambio ? "Guardar" : "Guardado"}</button>
            <button className={!cambio && !falta.length ? btnPrincipal : btnSec} disabled={busy || cambio || falta.length > 0} onClick={() => setConfirmar(true)}><Send size={16} strokeWidth={1.5} /> Mandar a firmar</button>
            <a className={btnSec} href={`${base}/pdf?id=${a.id}`} target="_blank" rel="noreferrer">Ver PDF <ArrowUpRight size={14} strokeWidth={1.5} /></a>
          </div>
        </section>

        <fieldset className="mt-6">
          <label className="block text-sm text-muted"><span className="mb-1.5 block">Nombre del acuerdo</span><input className={`${campo} text-fg`} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        </fieldset>
        {GRUPOS.map((g) => {
          const campos = CAMPOS.filter((c) => c.grupo === g && seUsa(c, d));
          if (!campos.length) return null;
          return (
            <fieldset key={g} className="mt-8">
              <legend className="mb-4 font-display text-lg font-medium">{g}</legend>
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                {campos.map((c) => <Entrada key={c.k} c={c} d={d} motivo={errorDe(c, limpio)} onChange={(v) => setD({ ...d, [c.k]: v })} />)}
              </div>
            </fieldset>
          );
        })}
        <button className={`${btnBorrar} -ml-3 mt-8`} disabled={busy} onClick={async () => { if (window.confirm(`¿Borrar el borrador "${a.title}"? No se puede deshacer.`) && (await accion({ action: "delete", id: a.id })).ok) onBorrado(); }}>Borrar borrador</button>
      </div>

      <div className="min-w-0 xl:sticky xl:top-6">
        <p className="mb-2 text-sm text-muted">Así queda. Tocá lo que está en amarillo para completarlo</p>
        <div className="overflow-y-auto rounded-xl ring-1 ring-line-strong xl:max-h-[calc(100dvh-7rem)]"><AcuerdoPapel c={contenido} onFalta={ir} /></div>
      </div>

      {confirmar && (
        <Ventana titulo="Mandar a firmar" onClose={cerrar}>
          <p className="text-sm text-muted">El texto queda cerrado: desde acá ya no se puede cambiar. Si después hay que corregir algo, se anula y se hace una copia.</p>
          <p className="mt-3 text-sm text-muted">Todavía no le llega nada a nadie: en el próximo paso elegís a quién mandarle su link.</p>
          <ul className="mt-4 divide-y divide-line rounded-lg border border-line text-sm">
            {[["run_", "RUN"], ["f1_", "Cliente"], ...(limpio.dos_firmantes === "si" ? [["f2_", "Cliente"]] : [])].map(([p, r]) => (
              <li key={p} className="px-3 py-2.5"><span className="font-medium">{p === "run_" ? limpio.run_firmante : limpio[`${p}nombre`]}</span> <span className="text-faint">· {r}</span><span className="block break-all text-muted">{limpio[`${p}email`]}</span></li>
            ))}
          </ul>
          <div className="mt-6 flex justify-end gap-2">
            <button className={btnSec} onClick={cerrar}>Volver</button>
            <button className={btnPrincipal} disabled={busy} onClick={async () => { await accion({ action: "send", id: a.id, rev: a.rev }); cerrar(); }}>{busy ? "Preparando…" : "Cerrar el texto"}</button>
          </div>
        </Ventana>
      )}
    </div>
  );
}

function Entrada({ c, d, motivo, onChange }: { c: CampoDef; d: Datos; motivo: string | null; onChange: (v: string) => void }) {
  const id = `ac-${c.k}`;
  const v = d[c.k] ?? "";
  const mal = motivo ? "border-amber-300/60" : "";
  const comun = { id, value: v, "aria-describedby": `${id}-n`, "aria-invalid": Boolean(motivo && v), autoComplete: "off" };
  // Los pesos se muestran con puntos; se guardan solo los números.
  const mostrado = c.tipo === "pesos" ? v.replace(/\D/g, "").replace(/\B(?=(\d{3})+$)/g, ".") : v;
  return (
    <div className={c.tipo === "largo" ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="mb-1.5 block text-sm text-muted">{c.label}{c.opcional && <span className="text-faint"> (opcional)</span>}</label>
      {c.tipo === "largo" ? (
        <textarea {...comun} rows={c.k === "alcance" ? 7 : 4} maxLength={c.max} className={`${campo} h-auto py-2 leading-relaxed ${mal}`} onChange={(e) => onChange(e.target.value)} />
      ) : c.tipo === "opcion" ? (
        <select {...comun} className={`${campo} ${mal}`} onChange={(e) => onChange(e.target.value)}>
          {!v && <option value="">Elegir…</option>}
          {c.opciones!.map(([o, t]) => <option key={o} value={o} className="bg-ink">{t}</option>)}
        </select>
      ) : (
        <input {...comun} value={mostrado} type={c.tipo === "fecha" ? "date" : c.tipo === "email" ? "email" : "text"} inputMode={["entero", "pesos", "dni"].includes(c.tipo) ? "numeric" : undefined} maxLength={200}
          className={`${campo} [color-scheme:dark] ${mal}`} onChange={(e) => onChange(c.tipo === "pesos" ? e.target.value.replace(/\D/g, "") : e.target.value)} />
      )}
      <p id={`${id}-n`} className={`mt-1 text-xs ${motivo ? "text-amber-200" : "text-faint"}`}>{motivo ? `${motivo}${c.ayuda && !v ? `. ${c.ayuda}` : ""}` : c.ayuda}</p>
    </div>
  );
}

function Seguimiento({ a, base, accion, busy, onCopia }: { a: Acuerdo; base: string; accion: Accion; busy: boolean; onCopia: () => void }) {
  const [aviso, setAviso] = useState<{ id: string; t: string; link?: string } | null>(null);
  const [anular, setAnular] = useState(false);
  const [motivo, setMotivo] = useState("");
  const cerrar = useCallback(() => setAnular(false), []);

  const copiar = async (f: Firmante) => {
    const r = await accion({ action: "link", id: a.id, signer: f.id });
    if (!r.ok || !r.link) return;
    const copiado = await navigator.clipboard.writeText(r.link).then(() => true, () => false);
    setAviso(copiado ? { id: f.id, t: "Copiado. Mandáselo solo a esta persona" } : { id: f.id, t: "Copialo de acá:", link: r.link });
  };
  const firmar = async (f: Firmante) => {
    // Se abre antes de pedir el link para que el navegador no lo bloquee.
    const w = window.open("", "_blank");
    const r = await accion({ action: "link", id: a.id, signer: f.id });
    if (w && r.link) { w.opener = null; w.location.href = r.link; } else { w?.close(); if (r.link) setAviso({ id: f.id, t: "Abrilo desde acá:", link: r.link }); }
  };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="min-w-0">
        <h2 className="font-display text-xl font-medium">{a.title}</h2>
        <div className="mt-2"><Estado a={a} /></div>
        {a.void_reason && <p className="mt-2 text-sm text-muted">Motivo: {a.void_reason}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <a className={a.status === "firmado" ? btnPrincipal : btnSec} href={`${base}/pdf?id=${a.id}`} target="_blank" rel="noreferrer">{a.status === "firmado" ? "Ver acuerdo firmado" : "Ver PDF"} <ArrowUpRight size={14} strokeWidth={1.5} /></a>
          {a.status === "enviado" && <button className={btnBorrar} disabled={busy} onClick={() => setAnular(true)}>Anular</button>}
          {a.status === "anulado" && <button className={btnPrincipal} disabled={busy} onClick={onCopia}>Hacer una copia para corregir</button>}
        </div>

        <h3 className="mt-8 font-display text-lg font-medium">Firmas</h3>
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
          {a.firmantes.map((f) => (
            <li key={f.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium">{f.name} <span className="text-sm font-normal text-faint">· {f.party === "prestador" ? "RUN" : "Cliente"}</span></p>
                  <p className="break-all text-sm text-muted">{f.email}</p>
                  <p className={`mt-1 text-sm ${f.signed_at ? "text-emerald-400" : "text-faint"}`}>{f.signed_at ? `Firmó el ${cuando(f.signed_at)}` : f.opened_at ? `Lo abrió el ${cuando(f.opened_at)}, todavía no firmó` : "Todavía no lo abrió"}</p>
                </div>
                {a.status === "enviado" && !f.signed_at && (
                  <div className="flex flex-wrap gap-2">
                    {f.party === "prestador" ? (
                      <button className={btnPrincipal} disabled={busy} onClick={() => firmar(f)}><PenLine size={16} strokeWidth={1.5} /> Firmar</button>
                    ) : (
                      <>
                        <button className={btnSec} disabled={busy} onClick={() => copiar(f)}><Copy size={16} strokeWidth={1.5} /> Copiar link</button>
                        <button className={btnSec} disabled={busy} onClick={async () => { if (window.confirm(`¿Mandarle el link por mail a ${f.name} (${f.email})?`) && (await accion({ action: "mail", id: a.id, signer: f.id })).ok) setAviso({ id: f.id, t: "Mail enviado" }); }}><Mail size={16} strokeWidth={1.5} /> Mandar mail</button>
                      </>
                    )}
                  </div>
                )}
              </div>
              {aviso?.id === f.id && <p role="status" className="mt-3 text-sm text-accent">{aviso.t}{aviso.link && <a href={aviso.link} target="_blank" rel="noreferrer" className="mt-1 block break-all text-muted underline">{aviso.link}</a>}</p>}
            </li>
          ))}
        </ul>

        <h3 className="mt-8 font-display text-lg font-medium">Registro</h3>
        <ol className="mt-3 space-y-2 text-sm">
          {a.eventos.map((e) => (
            <li key={e.seq} className="flex gap-4"><span className="w-28 shrink-0 tabular-nums text-faint">{cuando(e.at)}</span><span className="text-muted">{e.firmante ? `${e.firmante} ${EVENTO[e.type] ?? e.type}` : EVENTO[e.type] ?? e.type}</span></li>
          ))}
        </ol>
        {a.sha && <p className="mt-4 break-all text-xs text-faint">Huella del documento: {a.sha}</p>}
      </div>
      <div className="min-w-0 overflow-y-auto rounded-xl ring-1 ring-line-strong xl:sticky xl:top-6 xl:max-h-[calc(100dvh-5rem)]">{a.contenido && <AcuerdoPapel c={a.contenido} />}</div>

      {anular && (
        <Ventana titulo="Anular el acuerdo" onClose={cerrar}>
          <p className="text-sm text-muted">Los links dejan de servir y nadie más lo puede firmar. Queda guardado como anulado y podés hacer una copia para corregirlo.</p>
          <label className="mt-4 block text-sm text-muted"><span className="mb-1.5 block">Motivo</span><input autoFocus className={`${campo} text-fg`} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
          <div className="mt-6 flex justify-end gap-2">
            <button className={btnSec} onClick={cerrar}>Volver</button>
            <button className={btnPrincipal} disabled={busy || !motivo.trim()} onClick={async () => { await accion({ action: "void", id: a.id, reason: motivo }); cerrar(); }}>Anular</button>
          </div>
        </Ventana>
      )}
    </div>
  );
}
