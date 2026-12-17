import { ETAPAS, ESTADOS, SECCIONES, SECCION_KEYS, type Project } from "@/lib/hub-proyecto";

const TONO: Record<string, string> = {
  listo: "bg-emerald-500/15 text-emerald-300",
  en_curso: "bg-sky-500/15 text-sky-300",
  pendiente: "bg-amber-500/15 text-amber-300",
  bloqueado: "bg-rose-500/15 text-rose-300",
};

/**
 * Estado de un proyecto. La usa el cliente (con lo compartido) y RUN (vista previa "como el cliente").
 * No decide qué se ve: recibe el proyecto ya filtrado.
 */
export function ProyectoVista({ project, mostrarEtapa }: { project: Project; mostrarEtapa: boolean }) {
  return (
    <article className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight">{project.name}</h2>
        {project.headline && <p className="mt-2 text-lg">{project.headline}</p>}
        {project.summary && <p className="mt-2 max-w-3xl whitespace-pre-line text-sm text-muted">{project.summary}</p>}
      </div>

      {mostrarEtapa && (
        <ol className="grid grid-cols-5 gap-y-4 md:grid-cols-10" aria-label="Etapas del proyecto">
          {ETAPAS.map((e, i) => {
            const n = i + 1;
            const st = n < project.stage ? "done" : n === project.stage ? "now" : "next";
            return (
              <li key={e} className="relative pr-2 pt-6 text-xs" aria-current={st === "now" ? "step" : undefined}>
                <span className={`absolute left-0 right-0 top-2 h-1 ${st === "next" ? "bg-line-strong" : "bg-brand-violet"}`} />
                <span
                  className={`absolute left-0 top-0.5 size-4 rounded-full border-2 border-ink ${
                    st === "now" ? "bg-amber-400" : st === "done" ? "bg-brand-violet" : "bg-surface-2"
                  }`}
                />
                <b className={`block text-sm ${st === "now" ? "text-amber-300" : ""}`}>{n}</b>
                <span className={st === "next" ? "text-faint" : "text-muted"}>{e}</span>
              </li>
            );
          })}
        </ol>
      )}

      {SECCION_KEYS.map((s) => {
        const items = project.items.filter((i) => i.section === s);
        if (items.length === 0) return null;
        return (
          <section key={s}>
            <h3 className="font-display text-lg font-semibold">{SECCIONES[s]}</h3>
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
              {items.map((i) => (
                <li key={i.id} className="grid gap-1 p-4 md:grid-cols-[1fr_auto] md:items-start md:gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {i.url ? (
                        <a href={i.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-4 hover:decoration-fg">
                          {i.title}
                        </a>
                      ) : (
                        i.title
                      )}
                    </p>
                    {i.detail && <p className="mt-1 text-sm text-muted">{i.detail}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs md:justify-end">
                    {i.when_label && <span className="text-muted">{i.when_label}</span>}
                    {i.owner && <span className="rounded-full border border-line px-2 py-0.5 text-muted">{i.owner}</span>}
                    {s !== "enlace" && s !== "decision" && (
                      <span className={`rounded-full px-2 py-0.5 font-medium ${TONO[i.status]}`}>{ESTADOS[i.status]}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="text-xs text-faint">Actualizado el {new Date(project.updated_at).toLocaleDateString("es-AR")}.</p>
    </article>
  );
}
