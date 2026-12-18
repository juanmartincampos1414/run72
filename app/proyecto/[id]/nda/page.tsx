import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import { findLeadByHandle } from "@/lib/lead-slug";
import { buildNda } from "@/lib/legal/nda";
import { RUN_LEGAL } from "@/lib/legal/run";
import { PrintButton } from "@/components/legal/PrintButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acuerdo de confidencialidad",
  robots: { index: false, follow: false },
};

const linea = (v: string | null | undefined, largo = 22) => (v && v.trim() ? v : "_".repeat(largo));

/** Proyecto del NDA: título de la Fase 1 de la propuesta (sin el "Fase 1 —"), o genérico. */
function proyectoDe(lead: Record<string, unknown>): string {
  const p = lead.proposal as { phase1?: { title?: string } } | null;
  const t = p?.phase1?.title?.replace(/^fase\s*\d+\s*[—–-]\s*/i, "").trim();
  if (t) return t;
  const quien = (lead.company as string) || (lead.name as string);
  return quien ? `Desarrollo de software a medida para ${quien}` : "Desarrollo de software a medida";
}

export default async function NdaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSupabaseConfigured()) notFound();
  const lead = await findLeadByHandle(getSupabaseAdmin(), id, "id, name, company, proposal");
  if (!lead) notFound();

  const clienteNombre = (lead.name as string) || "";
  const clienteEmpresa = (lead.company as string) || null;
  const proyecto = proyectoDe(lead);
  const fecha = new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date());
  const clausulas = buildNda({ clienteNombre, clienteEmpresa, proyecto, fecha });

  const run = RUN_LEGAL;
  const firmas = [
    { rol: `Por ${run.marca}`, nombre: run.firmante },
    { rol: clienteEmpresa ? `Por EL CLIENTE (${clienteEmpresa})` : "EL CLIENTE", nombre: clienteNombre },
  ];

  return (
    <div className="min-h-screen bg-neutral-200 py-10 text-neutral-900 print:bg-white print:py-0">
      <style>{`
        @page { size: A4; margin: 18mm 18mm 20mm; }
        @media print {
          body { background: #fff !important; }
          body * { visibility: hidden; }
          #nda-doc, #nda-doc * { visibility: visible; }
          #nda-doc { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; padding: 0 !important; }
          .nda-clause { break-inside: avoid; }
          .nda-firmas { break-inside: avoid; }
        }
      `}</style>

      <div className="mx-auto mb-6 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 print:hidden">
        <p className="text-sm text-neutral-600">
          Acuerdo de confidencialidad · {clienteEmpresa ?? clienteNombre}
        </p>
        <PrintButton />
      </div>

      <article
        id="nda-doc"
        className="mx-auto max-w-[210mm] bg-white px-[18mm] py-[20mm] font-serif text-[11.5pt] leading-[1.6] shadow-xl"
      >
        <header className="mb-8 text-center">
          <p className="font-sans text-xs font-semibold uppercase tracking-[0.25em] text-neutral-500">{run.marca}</p>
          <h1 className="mt-2 font-sans text-xl font-bold uppercase tracking-wide">Acuerdo de confidencialidad</h1>
          <p className="mt-1 text-sm text-neutral-600">{proyecto}</p>
        </header>

        <p className="text-justify">
          Entre <strong>{run.marca}</strong>, de {linea(run.titular, 30)}, CUIT {linea(run.cuit, 16)}, con domicilio en{" "}
          {linea(run.domicilio, 34)} (en adelante, <strong>&ldquo;RUN&rdquo;</strong>), por una parte; y{" "}
          <strong>{linea(clienteNombre, 30)}</strong>, DNI/CUIT {linea(null, 16)}, con domicilio en {linea(null, 34)}
          {clienteEmpresa ? (
            <>
              , por sí y en representación de <strong>{clienteEmpresa}</strong>
            </>
          ) : null}{" "}
          (en adelante, <strong>&ldquo;EL CLIENTE&rdquo;</strong>), por la otra (juntas, las <strong>&ldquo;Partes&rdquo;</strong>),
          celebran el presente Acuerdo de Confidencialidad (el <strong>&ldquo;Acuerdo&rdquo;</strong>), sujeto a las siguientes
          cláusulas:
        </p>

        <ol className="mt-6 space-y-5">
          {clausulas.map((c, i) => (
            <li key={c.titulo} className="nda-clause">
              <h2 className="font-sans text-[10.5pt] font-bold uppercase tracking-wide">
                {i + 1}. {c.titulo}
              </h2>
              {c.parrafos.map((p, j) => (
                <p key={j} className="mt-1.5 text-justify">
                  {p}
                </p>
              ))}
            </li>
          ))}
        </ol>

        <p className="mt-8 text-justify">
          En prueba de conformidad, se firman dos ejemplares de un mismo tenor y a un solo efecto (o se firma
          digitalmente), en {linea(null, 24)}, el {fecha}.
        </p>

        <div className="nda-firmas mt-16 grid grid-cols-2 gap-12">
          {firmas.map((f) => (
            <div key={f.rol} className="text-sm">
              <div className="h-16 border-b border-neutral-800" />
              <p className="mt-2 font-sans font-semibold">{f.rol}</p>
              <p className="mt-1">Firma</p>
              <p className="mt-3">Aclaración: {linea(f.nombre, 20)}</p>
              <p className="mt-3">DNI: {linea(null, 20)}</p>
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}
