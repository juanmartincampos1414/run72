"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, FileText, PenLine, Trash2, Upload } from "lucide-react";
import { HubShell } from "./HubShell";
import { HUB_FOLDERS } from "@/lib/hub";

type Doc = {
  id: string;
  name: string;
  type: string | null;
  size: number | null;
  folder: string;
  created_at: string;
  url: string | null;
};

type AcuerdoCliente = { id: string; title: string; status: "enviado" | "firmado"; sent_at: string; signed_at: string | null; firmantes: { name: string; signed_at: string | null }[]; firmar: string | null };

export function HubDocuments() {
  const [acuerdos, setAcuerdos] = useState<AcuerdoCliente[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [folder, setFolder] = useState<string>("Todos");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      const d = await (await fetch("/api/hub/documents")).json();
      setDocs(d.documents ?? []);
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    fetch("/api/hub/agreements")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setAcuerdos(d.acuerdos))
      .catch(() => setError("No pudimos cargar tus acuerdos. Recargá la página."));
  }, []);

  async function upload(file: File) {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("folder", folder === "Todos" ? "General" : folder);
      const res = await fetch("/api/hub/documents", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo subir.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este documento?")) return;
    setDocs((d) => d.filter((x) => x.id !== id));
    await fetch(`/api/hub/documents?id=${id}`, { method: "DELETE" }).catch(() => {});
  }

  const shown = folder === "Todos" ? docs : docs.filter((d) => d.folder === folder);
  const folders = ["Todos", ...HUB_FOLDERS];

  return (
    <HubShell>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-[28px] font-medium tracking-tight md:text-[36px]">Documentos</h1>
            <p className="mt-2 text-[15px] text-muted">Contratos, facturas y papeles de tu negocio, ordenados y a mano</p>
          </div>
          <label className={`inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-fg px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90 focus-within:outline-2 focus-within:outline-accent ${uploading ? "pointer-events-none opacity-60" : ""}`}>
            <Upload size={16} strokeWidth={1.5} />
            {uploading ? "Subiendo…" : "Subir documento"}
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </label>
        </header>

        {acuerdos.length > 0 && (
          <section aria-label="Acuerdos" className="grid gap-3">
            {acuerdos.map((a) => {
              const faltan = a.firmantes.filter((f) => !f.signed_at).map((f) => f.name);
              return (
                <article key={a.id} className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-surface p-5 ${a.firmar ? "border-accent" : "border-line"}`}>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-medium">{a.title}</h2>
                    <p className="mt-1 text-sm text-muted">
                      {a.status === "firmado" ? `Firmado por todos el ${new Date(a.signed_at!).toLocaleDateString("es-AR")}` : `Falta que firme: ${faltan.join(", ")}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a href={`/api/hub/agreements/pdf?id=${a.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line-strong px-4 text-sm font-medium transition-colors hover:bg-surface-2">
                      Abrir <ArrowUpRight size={14} strokeWidth={1.5} />
                    </a>
                    {a.firmar && (
                      <a href={a.firmar} className="inline-flex h-10 items-center gap-2 rounded-lg bg-fg px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90"><PenLine size={16} strokeWidth={1.5} /> Leer y firmar</a>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
          <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1" role="tablist" aria-label="Carpetas">
            {folders.map((f) => {
              const count = f === "Todos" ? docs.length : docs.filter((d) => d.folder === f).length;
              const on = folder === f;
              return (
                <button
                  key={f}
                  role="tab"
                  aria-selected={on}
                  onClick={() => setFolder(f)}
                  className={`flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm transition-colors ${on ? "bg-surface-2 text-fg ring-1 ring-line-strong" : "text-muted hover:text-fg"}`}
                >
                  {f}
                  {count > 0 && <span className="text-xs tabular-nums text-faint">{count}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

        {loading ? (
          <p className="py-16 text-center text-sm text-faint">Cargando…</p>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-muted"><FileText size={20} strokeWidth={1.5} /></span>
            <p className="mt-4 text-[15px]">{folder === "Todos" ? "Todavía no hay documentos" : `No hay documentos en ${folder}`}</p>
            <p className="mt-1 text-sm text-faint">PDF, Word, Excel o fotos</p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((d) => (
              <li key={d.id} className="group flex flex-col rounded-xl border border-line bg-surface p-5 transition-colors hover:border-line-strong">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-10 shrink-0 items-end justify-center rounded-md bg-surface-2 pb-1.5 font-mono text-[10px] font-medium uppercase text-muted ring-1 ring-line">
                    {ext(d.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words text-[15px] font-medium leading-snug">{d.name}</p>
                    <p className="mt-1 text-xs tabular-nums text-faint">
                      {d.folder} · {new Date(d.created_at).toLocaleDateString("es-AR")}
                      {d.size ? ` · ${tamano(d.size)}` : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between">
                  {d.url ? (
                    <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium transition-colors hover:bg-surface-2">
                      Abrir <ArrowUpRight size={14} strokeWidth={1.5} />
                    </a>
                  ) : <span />}
                  <button onClick={() => remove(d.id)} aria-label={`Eliminar ${d.name}`} className="flex size-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-red-300">
                    <Trash2 size={16} strokeWidth={1.5} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </HubShell>
  );
}

function ext(name: string): string {
  const e = name.split(".").pop() ?? "";
  return e.length > 0 && e.length <= 4 ? e : "doc";
}

function tamano(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
