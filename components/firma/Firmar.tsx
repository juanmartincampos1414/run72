"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";
import { Logo } from "../Logo";
import { AcuerdoPapel } from "./AcuerdoPapel";
import { PadFirma, type PadHandle } from "./PadFirma";
import type { Contenido } from "@/lib/legal/acuerdo";

type Estado = {
  titulo: string; estado: "enviado" | "firmado" | "anulado"; contenido: Contenido; sha: string; conformidad: string;
  yo: { nombre: string; email: string; firmado: string | null; documento: string };
  firmantes: { nombre: string; parte: string; firmado: string | null; yo: boolean }[];
};
const entrada = "h-12 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900";
const negro = "inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-neutral-900 px-5 text-[15px] font-medium text-white transition-colors hover:bg-neutral-700 disabled:bg-neutral-300";

/** Lectura y firma de un acuerdo con link personal. Sin cuenta: el código que llega al mail confirma quién es. */
export function Firmar({ token }: { token: string }) {
  const url = `/api/firma/${encodeURIComponent(token)}`;
  const [e, setE] = useState<Estado | null>(null);
  const [roto, setRoto] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ documento: "", codigo: "", acepto: false });
  const pad = useRef<PadHandle>(null);

  const cargar = useCallback(async () => {
    const r = await fetch(url, { cache: "no-store" }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setRoto(j?.error ?? "No se pudo cargar. Revisá tu conexión y recargá la página.");
    setE(j);
  }, [url]);
  useEffect(() => {
    cargar();
    // Se avisa desde el navegador: la vista previa de WhatsApp no cuenta como "lo abrió".
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "abrir" }) }).catch(() => {});
  }, [url, cargar]);

  async function mandar(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (r?.ok) return true;
    if (j?.motivo === "ya_firmo" || j?.motivo === "cerrado") await cargar();
    // Un 429 por pedir dos códigos seguidos no es un problema: el anterior sigue sirviendo.
    if (j?.motivo === "esperar") setEnviado(true);
    setError(j?.error ?? "Se cortó la conexión y no sabemos si quedó registrado. Recargá la página para verlo antes de repetir.");
    return false;
  }

  async function firmar(ev: React.FormEvent) {
    ev.preventDefault();
    if (await mandar({ action: "firmar", documento: f.documento, codigo: f.codigo, acepto: f.acepto, sha: e!.sha, firma: pad.current?.png() ?? null })) {
      await cargar();
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  const firmaron = e?.firmantes.filter((x) => x.firmado).length ?? 0;
  return (
    <div className="min-h-dvh bg-neutral-100 text-neutral-900">
      <header className="bg-ink px-5 py-4 text-fg"><div className="mx-auto max-w-3xl"><Logo size={28} /></div></header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        {roto ? (
          <p role="alert" className="rounded-xl bg-white p-6">{roto}</p>
        ) : !e ? (
          <p className="py-20 text-center text-neutral-500">Cargando…</p>
        ) : (
          <>
            <h1 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
              {e.estado === "anulado" ? "Este acuerdo se anuló" : e.estado === "firmado" ? "Ya firmaron todos" : e.yo.firmado ? "Listo, tu firma quedó registrada" : `${e.yo.nombre}, este es tu acuerdo para firmar`}
            </h1>
            <p className="mt-2 text-neutral-600">
              {e.estado === "anulado" ? "No hace falta que firmes nada. Si tenés dudas, escribinos a hola@run72.app."
                : e.estado === "firmado" ? "Te mandamos tu ejemplar por mail. También lo podés descargar desde acá."
                : e.yo.firmado ? "Cuando firmen los demás te mandamos tu ejemplar por mail."
                : "Leelo completo. Al final pedís un código por mail y lo firmás."}
            </p>

            {e.estado !== "anulado" && (
              <>
                <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  {e.firmantes.map((x, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className={`flex size-5 items-center justify-center rounded-full ${x.firmado ? "bg-emerald-600 text-white" : "border border-neutral-400"}`}>{x.firmado && <Check size={12} strokeWidth={2.5} />}</span>
                      {x.nombre}{x.yo && " (vos)"} <span className="text-neutral-500">{x.firmado ? "firmó" : "falta"}</span>
                    </li>
                  ))}
                </ul>
                <a href={`${url}/pdf`} target="_blank" rel="noreferrer" className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium hover:bg-neutral-50"><Download size={16} strokeWidth={1.5} /> {e.estado === "firmado" ? "Descargar el acuerdo firmado" : "Descargar en PDF"}</a>
                <div className="mt-6 overflow-hidden rounded-xl ring-1 ring-neutral-200"><AcuerdoPapel c={e.contenido} /></div>
              </>
            )}

            {e.estado === "enviado" && !e.yo.firmado && (
              <form onSubmit={firmar} className="mt-8 rounded-xl bg-white p-5 ring-1 ring-neutral-200 sm:p-8">
                <h2 className="text-xl font-semibold">Firmar</h2>
                <div className="mt-5">
                  <p className="mb-1.5 text-sm font-medium">Tu firma <span className="font-normal text-neutral-500">(si no la dibujás, va tu nombre escrito)</span></p>
                  <PadFirma ref={pad} />
                </div>
                <label className="mt-5 block text-sm font-medium"><span className="mb-1.5 block">Tu {e.yo.documento}</span>
                  <input className={entrada} inputMode="numeric" autoComplete="off" maxLength={20} required value={f.documento} onChange={(x) => setF({ ...f, documento: x.target.value })} />
                </label>
                <label className="mt-5 flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed">
                  <input type="checkbox" required className="mt-1 size-5 shrink-0 accent-neutral-900" checked={f.acepto} onChange={(x) => setF({ ...f, acepto: x.target.checked })} /> {e.conformidad}
                </label>
                {!enviado ? (
                  <div className="mt-6">
                    <button type="button" className={`${negro} w-full sm:w-auto`} disabled={busy || !f.acepto || !f.documento.trim()} onClick={async () => { if (await mandar({ action: "codigo" })) setEnviado(true); }}>{busy ? "Mandando…" : "Mandarme el código"}</button>
                    <p className="mt-2 text-sm text-neutral-500">Te llega a {e.yo.email}</p>
                  </div>
                ) : (
                  <div className="mt-6">
                    <label className="block text-sm font-medium"><span className="mb-1.5 block">Código que te llegó a {e.yo.email}</span>
                      <input className={`${entrada} max-w-52 text-xl tabular-nums tracking-[0.25em]`} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={7} required value={f.codigo} onChange={(x) => setF({ ...f, codigo: x.target.value })} />
                    </label>
                    <div className="mt-5 flex flex-wrap items-center gap-4">
                      <button className={`${negro} w-full sm:w-auto`} disabled={busy || f.codigo.replace(/\D/g, "").length !== 6}>{busy ? "Firmando…" : "Firmar el acuerdo"}</button>
                      <button type="button" className="text-sm underline underline-offset-4 disabled:text-neutral-400" disabled={busy} onClick={() => mandar({ action: "codigo" })}>Mandar otro código</button>
                    </div>
                  </div>
                )}
                {error && <p role="alert" className="mt-4 text-[15px] text-red-700">{error}</p>}
                <p className="mt-6 text-[13px] leading-relaxed text-neutral-500">Al firmar guardamos la fecha y hora, tu email confirmado, la dirección de internet (IP) y el navegador que usaste, como prueba de la firma.</p>
              </form>
            )}
            {e.estado === "enviado" && e.yo.firmado && <p className="mt-6 text-sm text-neutral-500">Firmaron {firmaron} de {e.firmantes.length}.</p>}
          </>
        )}
      </main>
    </div>
  );
}
