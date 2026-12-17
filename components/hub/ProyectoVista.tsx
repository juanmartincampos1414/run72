import { ArrowUpRight, BookOpen, Check, Clock, Eye, EyeOff, Globe, LogIn, Loader, OctagonAlert, Pencil, Plus, type LucideIcon } from "lucide-react";
import { StagePin } from "./StagePin";
import { ETAPAS, ESTADOS, esDeRun, proximoHito, urlCorta, type EstadoItem, type Project, type ProjectItem } from "@/lib/hub-proyecto";

/** Controles de RUN sobre la misma vista. Sin esto (el cliente), no se dibuja ninguno. */
export type EditCtl = {
  busy: boolean;
  onEditProject: () => void;
  onEdit: (i: ProjectItem) => void;
  onShare: (i: ProjectItem, shared: boolean) => void;
  onAdd: (s: ProjectItem["section"]) => void;
};

/**
 * Estado de un proyecto. La usa el cliente (con lo compartido) y RUN (vista previa "como el cliente").
 * No decide qué se ve: recibe el proyecto ya filtrado. `mostrarEtapa` = RUN comparte etapa, titular y resumen.
 */
export function ProyectoVista({ project, mostrarEtapa, edit }: { project: Project; mostrarEtapa: boolean; edit?: EditCtl }) {
  const of = (s: ProjectItem["section"]) => project.items.filter((i) => i.section === s);
  const pendientes = of("pendiente");
  const deCliente = pendientes.filter((i) => !esDeRun(i.owner));
  const deRun = pendientes.filter((i) => esDeRun(i.owner));
  const estado = of("estado");
  const crono = of("cronograma");
  const enlaces = of("enlace");
  const decisiones = of("decision");
  const costos = of("costo");
  const hito = proximoHito(project);
  const faltan = deCliente.filter((i) => i.status !== "listo");

  return (
    <article className="flex flex-col gap-10">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{project.name}</p>
          {edit && (
            <button type="button" onClick={edit.onEditProject} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm transition-colors hover:bg-surface-2">
              <Pencil size={16} strokeWidth={1.5} /> Editar etapa y resumen
            </button>
          )}
        </div>
        <h1 className="mt-2 max-w-3xl font-display text-[28px] font-medium leading-[1.15] tracking-tight md:text-[40px]">
          {mostrarEtapa && project.headline ? project.headline : "Estado de tu proyecto"}
        </h1>
        {mostrarEtapa && project.summary && (
          <p className="mt-4 max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-muted">{project.summary}</p>
        )}
      </header>

      {mostrarEtapa && <HojaDeRuta stage={project.stage} hito={hito} />}

      {(edit || deCliente.length > 0 || deRun.length > 0) && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <section className="rounded-2xl border border-line bg-surface p-5 md:p-6" aria-labelledby="pv-vos">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="pv-vos" className="font-display text-xl font-medium tracking-tight">{edit ? "Lo que necesitamos del cliente" : "Lo que necesitamos de vos"}</h2>
              <span className="flex items-baseline gap-3">
                {faltan.length > 0 && <span className="text-sm tabular-nums text-faint">{faltan.length} {faltan.length === 1 ? "pendiente" : "pendientes"}</span>}
                {edit && <Agregar onClick={() => edit.onAdd("pendiente")} />}
              </span>
            </div>
            {deCliente.length === 0 ? (
              <p className="mt-5 flex items-center gap-2 text-sm text-muted">
                <Check size={16} strokeWidth={1.5} className="text-emerald-300" /> {edit ? "Nada pendiente del cliente" : "Por ahora no necesitamos nada de vos"}
              </p>
            ) : (
              <ol className="mt-5 flex flex-col gap-3">
                {deCliente.map((i, n) => (
                  <li key={i.id} className="grid grid-cols-[24px_1fr] gap-4 rounded-xl bg-surface-2 p-4 ring-1 ring-line">
                    {i.status === "listo" ? <Check size={18} strokeWidth={1.75} className="mx-auto mt-0.5 text-emerald-300" aria-label="Listo" /> : <StagePin n={n + 1} state="next" />}
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium leading-snug">{i.title}</p>
                      {i.detail && <p className="mt-1 text-sm leading-relaxed text-muted">{i.detail}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                        {i.owner && <Persona nombre={i.owner} />}
                        {i.when_label && <span className="flex items-center gap-1.5 text-xs text-muted"><Clock size={14} strokeWidth={1.5} />{i.when_label}</span>}
                        {i.url && <Abrir url={i.url} />}
                        {edit && <Controles i={i} edit={edit} />}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {deRun.length > 0 && (
            <section className="rounded-2xl border border-line bg-surface p-5 md:p-6" aria-labelledby="pv-run">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="pv-run" className="font-display text-xl font-medium tracking-tight">Lo que estamos haciendo</h2>
                <span className="text-sm tabular-nums text-faint">{deRun.length}</span>
              </div>
              <ul className="mt-5 flex flex-col divide-y divide-line">
                {deRun.map((i) => (
                  <li key={i.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[15px] leading-snug">{i.title}</p>
                      <Estado s={i.status} />
                    </div>
                    {i.detail && <p className="mt-1 text-sm leading-relaxed text-muted">{i.detail}</p>}
                    {(i.owner || i.when_label) && (
                      <p className="mt-2 text-xs text-faint">{[i.owner, i.when_label].filter(Boolean).join(" · ")}</p>
                    )}
                    {edit && <div className="mt-2 flex"><Controles i={i} edit={edit} /></div>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {(edit || estado.length > 0) && (
        <section aria-labelledby="pv-estado">
          <Titulo id="pv-estado" onAdd={edit && (() => edit.onAdd("estado"))}>Cómo está hoy</Titulo>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {estado.map((i) => (
              <li key={i.id} className="flex flex-col rounded-xl border border-line bg-surface p-4 md:p-5">
                <div className="flex h-6 items-center justify-between gap-3">
                  <Estado s={i.status} />
                  {i.url && (
                    <a href={i.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${i.title}`} className="-mr-1.5 flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg">
                      <ArrowUpRight size={16} strokeWidth={1.5} />
                    </a>
                  )}
                </div>
                <p className="mt-2 text-[15px] font-medium leading-snug">{i.title}</p>
                {i.detail && <p className="mt-1 text-sm leading-relaxed text-muted">{i.detail}</p>}
                {edit && <div className="mt-auto flex pt-3"><Controles i={i} edit={edit} /></div>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(edit || crono.length > 0) && (
        <section className="rounded-2xl border border-line bg-surface p-5 md:p-6" aria-labelledby="pv-crono">
          <Titulo id="pv-crono" onAdd={edit && (() => edit.onAdd("cronograma"))}>Cronograma</Titulo>
          <ol className="mt-6">
            {crono.map((i, n) => {
              const st = i.status === "listo" ? "done" : i.id === hito?.id ? "now" : "next";
              const last = n === crono.length - 1;
              return (
                <li key={i.id} className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-4 md:grid-cols-[120px_24px_minmax(0,1fr)]">
                  <p className={`hidden pt-0.5 text-right text-sm tabular-nums md:block ${st === "now" ? "font-medium text-fg" : "text-muted"}`}>{i.when_label ?? ""}</p>
                  <div className="relative flex justify-center">
                    <StagePin n={st === "done" ? null : n + 1} state={st} />
                    {st === "done" && <Check size={14} strokeWidth={2} className="absolute top-[5px] text-ink" aria-hidden />}
                    {!last && <span className="absolute bottom-0 top-7 w-px bg-line-strong" aria-hidden />}
                  </div>
                  <div className={last ? "" : "pb-6"}>
                    {i.when_label && <p className={`mb-1 text-sm tabular-nums md:hidden ${st === "now" ? "font-medium text-accent" : "text-muted"}`}>{i.when_label}</p>}
                    <p className={`text-[15px] leading-snug ${st === "now" ? "font-medium" : ""}`}>{i.title}</p>
                    {i.detail && <p className="mt-1 text-sm text-muted">{i.detail}</p>}
                    {i.owner && <p className="mt-1 text-xs text-faint">{i.owner}</p>}
                    {edit && <div className="mt-2 flex"><Controles i={i} edit={edit} /></div>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {(edit || enlaces.length > 0) && (
        <section aria-labelledby="pv-enlaces">
          <Titulo id="pv-enlaces" onAdd={edit && (() => edit.onAdd("enlace"))}>Enlaces</Titulo>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {enlaces.map((i) => {
              const Icon = iconoEnlace(i);
              const inner = (
                <>
                  <span className="flex size-10 items-center justify-center rounded-lg bg-surface-2 text-muted ring-1 ring-line">
                    <Icon size={18} strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium">{i.title}</span>
                    <span className="block truncate text-sm text-muted">{i.url ? urlCorta(i.url) : i.detail}</span>
                  </span>
                  {i.url && <ArrowUpRight size={16} strokeWidth={1.5} className="shrink-0 text-faint transition-colors group-hover:text-fg" />}
                </>
              );
              return (
                <li key={i.id}>
                  {i.url ? (
                    <a href={i.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-4 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-2">
                      {inner}
                    </a>
                  ) : (
                    <div className="flex items-center gap-4 rounded-xl border border-line bg-surface p-4">{inner}</div>
                  )}
                  {edit && <div className="mt-2 flex px-1"><Controles i={i} edit={edit} /></div>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {([["Decisiones", "decision", decisiones], ["Costos", "costo", costos]] as const).map(([t, key, list]) =>
        edit || list.length > 0 ? (
          <section key={key} className="rounded-2xl border border-line bg-surface p-5 md:p-6">
            <Titulo onAdd={edit && (() => edit.onAdd(key))}>{t}</Titulo>
            {list.length === 0 && <p className="mt-2 text-sm text-faint">Nada cargado</p>}
            <ul className="mt-4 flex flex-col divide-y divide-line">
              {list.map((i) => (
                <li key={i.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-[15px]">{i.title}</p>
                  {i.detail && <p className="mt-0.5 text-sm text-muted">{i.detail}</p>}
                  {edit && <div className="mt-2 flex"><Controles i={i} edit={edit} /></div>}
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}

      <p className="text-xs text-faint">Actualizado el {new Date(project.updated_at).toLocaleDateString("es-AR")}</p>
    </article>
  );
}

function Titulo({ id, children, onAdd }: { id?: string; children: React.ReactNode; onAdd?: () => void }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="font-display text-xl font-medium tracking-tight">{children}</h2>
      {onAdd && <Agregar onClick={onAdd} />}
    </div>
  );
}

function Agregar({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-fg">
      <Plus size={16} strokeWidth={1.5} className="self-center" /> Agregar
    </button>
  );
}

/** Quién ve el ítem (se cambia con un clic) y editar. Solo del lado de RUN. */
function Controles({ i, edit }: { i: ProjectItem; edit: EditCtl }) {
  const Icon = i.shared ? Eye : EyeOff;
  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        disabled={edit.busy}
        aria-pressed={i.shared}
        aria-label={i.shared ? `Lo ve el cliente: ${i.title}` : `Solo RUN: ${i.title}`}
        title={i.shared ? "Lo ve el cliente. Clic para ocultarlo" : "Solo lo ve RUN. Clic para mostrárselo al cliente"}
        onClick={() => edit.onShare(i, !i.shared)}
        className={`-ml-2 inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs transition-colors hover:bg-surface-2 disabled:opacity-50 ${i.shared ? "text-muted" : "text-accent"}`}
      >
        <Icon size={16} strokeWidth={1.5} /> {!i.shared && "Solo RUN"}
      </button>
      <button type="button" title="Editar" aria-label={`Editar ${i.title}`} onClick={() => edit.onEdit(i)} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-fg">
        <Pencil size={16} strokeWidth={1.5} />
      </button>
    </span>
  );
}

/** La hoja de ruta: 10 etapas con la actual marcada y el próximo hito. Es el momento visual de la pantalla. */
function HojaDeRuta({ stage, hito }: { stage: number; hito: ProjectItem | null }) {
  const pct = ((stage - 1) / (ETAPAS.length - 1)) * 100;
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 md:p-8" aria-label="Hoja de ruta del proyecto">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm tabular-nums text-muted">Etapa {stage} de {ETAPAS.length}</p>
          <p className="mt-1 font-display text-[26px] font-medium tracking-tight">{ETAPAS[stage - 1]}</p>
        </div>
        {hito && (
          <div className="sm:text-right">
            <p className="text-xs text-faint">Próximo hito</p>
            <p className="mt-1 text-[15px] font-medium">{hito.title}</p>
            {hito.when_label && <p className="text-sm tabular-nums text-accent">{hito.when_label}</p>}
          </div>
        )}
      </div>

      {/* Escritorio y tablet: la ruta con los 10 hitos */}
      <ol className="relative mt-10 hidden grid-cols-10 sm:grid">
        <span className="absolute left-[5%] right-[5%] top-3 h-px bg-line-strong" aria-hidden />
        <span className="absolute left-[5%] top-3 h-px bg-fg/60" style={{ width: `${pct * 0.9}%` }} aria-hidden />
        {ETAPAS.map((e, i) => {
          const n = i + 1;
          const st = n < stage ? "done" : n === stage ? "now" : "next";
          return (
            <li key={e} className="relative flex flex-col items-center gap-3 px-1 text-center" aria-current={st === "now" ? "step" : undefined}>
              <span className="relative flex">
                <StagePin n={st === "done" ? null : n} state={st} />
                {st === "done" && <Check size={14} strokeWidth={2} className="absolute left-[5px] top-[5px] text-ink" aria-hidden />}
              </span>
              <span className={`text-[11px] leading-tight md:text-xs ${st === "now" ? "font-medium text-fg" : st === "done" ? "text-muted" : "text-faint"}`}>{e}</span>
            </li>
          );
        })}
      </ol>

      {/* Celular: barra segmentada */}
      <div className="mt-6 sm:hidden">
        <div className="grid grid-cols-10 gap-1" aria-hidden>
          {ETAPAS.map((e, i) => (
            <span key={e} className={`h-1.5 rounded-full ${i + 1 < stage ? "bg-fg/60" : i + 1 === stage ? "bg-accent" : "bg-line-strong"}`} />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          {stage > 1 && <>Antes: {ETAPAS[stage - 2]}</>}
          {stage > 1 && stage < ETAPAS.length && " · "}
          {stage < ETAPAS.length && <>Sigue: {ETAPAS[stage]}</>}
        </p>
      </div>
    </section>
  );
}

const ESTADO_UI: Record<EstadoItem, { icon: LucideIcon; cls: string }> = {
  listo: { icon: Check, cls: "text-emerald-300" },
  en_curso: { icon: Loader, cls: "text-sky-300" },
  pendiente: { icon: Clock, cls: "text-amber-200" },
  bloqueado: { icon: OctagonAlert, cls: "text-rose-300" },
};

function Estado({ s }: { s: EstadoItem }) {
  const { icon: Icon, cls } = ESTADO_UI[s];
  return (
    <span className={`flex shrink-0 items-center gap-1.5 text-xs font-medium ${cls}`}>
      <Icon size={14} strokeWidth={1.75} /> {ESTADOS[s]}
    </span>
  );
}

function Persona({ nombre }: { nombre: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <span className="flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-medium text-fg ring-1 ring-line-strong" aria-hidden>
        {nombre.trim().charAt(0).toUpperCase()}
      </span>
      {nombre}
    </span>
  );
}

function Abrir({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
    >
      Abrir <ArrowUpRight size={14} strokeWidth={1.5} />
    </a>
  );
}

function iconoEnlace(i: ProjectItem): LucideIcon {
  const s = `${i.title} ${i.url ?? ""}`.toLowerCase();
  if (/ayuda|tutorial|gu[ií]a/.test(s)) return BookOpen;
  if (/ingresar|login|sistema|entrar/.test(s)) return LogIn;
  return Globe;
}
