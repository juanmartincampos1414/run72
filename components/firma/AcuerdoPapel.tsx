import type { Contenido } from "@/lib/legal/acuerdo";

/** El acuerdo como hoja. Con `onFalta`, cada dato sin completar es un botón que lleva a su campo. */
export function AcuerdoPapel({ c, onFalta }: { c: Contenido; onFalta?: (k: string) => void }) {
  return (
    <article lang="es-AR" className="bg-white px-5 py-8 text-[14px] leading-[1.6] text-neutral-900 sm:px-10 sm:py-12">
      <h2 className="text-balance text-center text-[17px] font-semibold leading-snug">{c.titulo}</h2>
      {c.subtitulo && <p className="mt-1 text-center text-neutral-500">{c.subtitulo}</p>}
      <div className="mt-6">
        {c.bloques.map((b, i) =>
          b.tipo === "titulo" ? (
            <h3 key={i} className="mb-1 mt-5 font-semibold">{b.t}</h3>
          ) : b.tipo === "tabla" ? (
            <table key={i} className="my-3 w-full border-collapse text-left text-[13px]">
              <tbody>
                {b.filas.map((f, j) => (
                  <tr key={j} className={j === 0 ? "bg-neutral-100 font-semibold" : ""}>
                    {f.map((t, k) => <td key={k} className="border border-neutral-300 px-2 py-1.5">{t}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p key={i} className="mb-2">
              {b.tramos.map((t, j) =>
                t.falta ? (
                  onFalta && t.falta !== "fecha" ? (
                    <button key={j} type="button" onClick={() => onFalta(t.falta!)} className="rounded bg-amber-200 px-1 font-medium text-neutral-900 underline decoration-dotted underline-offset-2 hover:bg-amber-300">{t.t}</button>
                  ) : (
                    <mark key={j} className={`rounded px-1 text-neutral-700 ${t.falta === "fecha" ? "bg-neutral-200" : "bg-amber-200"}`}>{t.falta === "fecha" ? "fecha del envío a firmar" : t.t}</mark>
                  )
                ) : t.b ? (
                  <strong key={j} className="font-semibold">{t.t}</strong>
                ) : (
                  <span key={j}>{t.t}</span>
                ),
              )}
            </p>
          ),
        )}
      </div>
      <div className="mt-8 grid gap-4 border-t border-neutral-200 pt-5 sm:grid-flow-col sm:auto-cols-fr">
        {c.firmantes.map((f, i) => (
          <div key={i} className="text-center">
            <p className="font-medium">{f.linea1}</p>
            <p className="text-[13px] text-neutral-500">{f.linea2}</p>
          </div>
        ))}
      </div>
    </article>
  );
}
