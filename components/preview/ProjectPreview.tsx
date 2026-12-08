"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Logo } from "../Logo";
import { PilotProposal, type PilotContent } from "./PilotProposal";
import { HeroVisual, type HeroVariant } from "./HeroVisual";
import { CheckIcon, BoltIcon, MailIcon } from "../icons";
import { cn } from "@/lib/cn";
import { SITE } from "@/lib/content";
import { formatARS } from "@/lib/pricing";
import type { ProjectPreview as Preview } from "@/lib/types";

const ease = [0.16, 1, 0.3, 1] as const;

type State = "loading" | "ready" | "error";

type Opportunity = { title: string; build: string; revenue: string; read: string };
type Scenario = {
  key: string;
  name: string;
  tagline: string;
  includes: string[];
  total: number; // con IVA
  deposit: number;
  recommended?: boolean;
};
type RoadmapStep = { period: string; title: string; detail?: string; milestone: string };
type Roadmap = { unit: string; steps: RoadmapStep[] };
type Proposal = {
  positioning?: string;
  summary?: string;
  opportunities?: Opportunity[];
  recommendation?: string;
  phase1?: { title: string; why: string; scope: string[] };
  nextPhases?: { title: string; detail: string }[];
  roadmap?: Roadmap | null;
  scenarios?: Scenario[];
  depositPercent?: number;
  /** Meses de garantía post-entrega (default 2). */
  warrantyMonths?: number;
  // Plantilla con diseño propio (ver PilotProposal).
  template?: string;
  pilot?: PilotContent;
  // compat formato viejo
  draft?: string;
};

/** Demo funcional del proyecto (lead_demos), solo si está prendida desde el panel. */
type Demo = { slug: string; title: string | null; tagline: string | null; url: string };

/** Marca del cliente para tematizar la propuesta (colores + logo). Opcional. */
type Brand = {
  name?: string;
  logoUrl?: string;
  primary?: string; // acento principal (links, kickers) → --color-brand-cyan
  mid?: string; //                                       → --color-brand-blue
  accent?: string; //                                    → --color-brand-violet
  heroVariant?: HeroVariant; // efecto animado del hero por rubro (default "ecg" / salud)
  theme?: "light"; // fondo claro (tokens en .run-light de globals.css); default oscuro
};

/** Convierte "#eb5e21" a "235,94,33" para usar en rgba() del hero/glow. */
function hexToRgb(hex?: string): [number, number, number] | null {
  if (!hex) return null;
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

export function ProjectPreview({ leadId }: { leadId: string }) {
  const [state, setState] = useState<State>("loading");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [clientName, setClientName] = useState<string | null>(null);
  const [brand, setBrand] = useState<Brand | null>(null);
  const [demo, setDemo] = useState<Demo | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [comments, setComments] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const res = await fetch("/api/preview/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ leadId }),
        });
        const data = await res.json();
        if (!alive) return;
        if (data.proposal) setProposal(data.proposal as Proposal);
        if (data.name) setClientName(data.name as string);
        if (data.brand) setBrand(data.brand as Brand);
        if (data.demo) setDemo(data.demo as Demo);
        if (data.preview) setPreview(data.preview as Preview);
        if (data.proposal || data.preview) setState("ready");
        else setState("error");
      } catch {
        if (alive) setState("error");
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [leadId]);

  async function saveFeedback(r: number, c: string) {
    setRating(r);
    setSaved(false);
    await fetch("/api/preview/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId, rating: r, comments: c }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const structured = Array.isArray(proposal?.scenarios) && proposal!.scenarios!.length > 0;
  const hasMockups = !!preview && preview.mockups.length > 0;
  const hasRoadmap = !!proposal?.roadmap && (proposal.roadmap.steps?.length ?? 0) > 0;
  // Seed del visual del hero derivado del lead → patrón único por cliente.
  const heroSeed = useMemo(() => {
    let x = 0;
    for (let i = 0; i < leadId.length; i++) x = (x * 31 + leadId.charCodeAt(i)) % 1000;
    return x / 160;
  }, [leadId]);

  // Branding por lead: si el lead tiene marca, sobreescribimos los tokens de color
  // (--color-brand-*) en el root → toda la propuesta toma la paleta del cliente.
  const brandStyle = brand
    ? ({
        ...(brand.primary ? { "--color-brand-cyan": brand.primary } : {}),
        ...(brand.mid ? { "--color-brand-blue": brand.mid } : {}),
        ...(brand.accent ? { "--color-brand-violet": brand.accent } : {}),
      } as React.CSSProperties)
    : undefined;
  // Paleta RGB para el visual del hero (default = cyan/blue/violet de RUN).
  const heroPalette = useMemo(() => {
    const p = [hexToRgb(brand?.primary), hexToRgb(brand?.mid), hexToRgb(brand?.accent)].filter(
      Boolean,
    ) as [number, number, number][];
    return p.length >= 2 ? p : undefined;
  }, [brand]);
  const glowRgb = heroPalette?.[1] ?? heroPalette?.[0] ?? [99, 102, 241];

  const nav = [
    proposal?.opportunities?.length ? { id: "oportunidad", label: "Oportunidad" } : null,
    proposal?.phase1 ? { id: "propuesta", label: "Propuesta" } : null,
    hasRoadmap ? { id: "roadmap", label: "Roadmap" } : null,
    structured ? { id: "inversion", label: "Inversión" } : null,
    hasMockups ? { id: "preview", label: "Cómo se vería" } : null,
  ].filter(Boolean) as { id: string; label: string }[];

  if (state === "ready" && proposal?.template === "pilot" && proposal.pilot) {
    return <PilotProposal c={proposal.pilot} name={clientName} demoUrl={demo?.url} />;
  }

  return (
    <div id="top" className={cn("min-h-screen", brand?.theme === "light" && "run-light")} style={brandStyle}>
      <header className="sticky top-0 z-30 border-b border-line bg-ink/80 backdrop-blur">
        <div className="container-x flex items-center justify-between py-3.5">
          {/* Esta página la ve el cliente: el logo y "Volver" NO salen al sitio de
              RUN, se quedan en la propuesta (scroll al inicio). Si el lead tiene
              marca, mostramos el logo del cliente (en un chip claro para que lea
              sobre el fondo oscuro). */}
          <a href="#top" aria-label="Inicio de la propuesta" className="flex items-center gap-3">
            {brand?.logoUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={brand.logoUrl} alt={brand.name ?? "Cliente"} className="h-9 w-auto" />
                <span className="hidden text-xs text-faint sm:inline">
                  por <span className="font-semibold text-muted">RUN</span>
                </span>
              </>
            ) : (
              <Logo />
            )}
          </a>
          {nav.length > 0 && (
            <nav className="hidden items-center gap-5 text-sm text-muted md:flex">
              {nav.map((n) => (
                <a key={n.id} href={`#${n.id}`} className="transition-colors hover:text-fg">
                  {n.label}
                </a>
              ))}
            </nav>
          )}
          <a href="#top" className="text-sm text-muted transition-colors hover:text-fg">
            Volver arriba
          </a>
        </div>
      </header>

      <main>
        {state === "loading" && (
          <div className="container-x">
            <Centered title="Preparando tu propuesta" text="Estamos ordenando todo lo que hablamos. Un momento." spinner />
          </div>
        )}

        {state === "error" && (
          <div className="container-x mx-auto max-w-2xl">
            <Centered
              title="Estamos preparando tu propuesta"
              text="En un momento vas a ver todo lo que conversamos y la primera visión de tu proyecto. Si no aparece, recargá o escribinos."
            />
            <Contact />
          </div>
        )}

        {state === "ready" && proposal && (
          <>
            {/* HERO */}
            <section className="relative overflow-hidden border-b border-line bg-ink">
              {/* Visual animado del rubro (ECG salud / knight's tour ajedrez / …)
                  en la paleta del cliente. Se elige con leads.brand.heroVariant. */}
              <HeroVisual
                seed={heroSeed}
                palette={heroPalette}
                variant={brand?.heroVariant ?? "ecg"}
                className="absolute inset-0 h-full w-full opacity-95"
              />
              {/* Glow de marca para dar profundidad (sólo en tema oscuro) */}
              {brand?.theme !== "light" && <div
                className="pointer-events-none absolute -right-20 top-1/2 h-[520px] w-[520px] -translate-y-1/2 rounded-full opacity-50 blur-3xl"
                style={{
                  background: `radial-gradient(circle, rgba(${glowRgb[0]},${glowRgb[1]},${glowRgb[2]},0.35), rgba(${glowRgb[0]},${glowRgb[1]},${glowRgb[2]},0.12) 55%, transparent 70%)`,
                }}
              />}
              {/* Overlays para legibilidad del texto */}
              <div
                className={cn(
                  "pointer-events-none absolute inset-0 bg-gradient-to-r",
                  brand?.theme === "light"
                    ? "from-ink from-30% via-ink/70 via-45% to-transparent to-60%"
                    : "from-ink via-ink/75 to-ink/10",
                )}
              />
              <div className={cn("pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink to-transparent", brand?.theme === "light" ? "h-12" : "h-40")} />
              <div className="container-x relative py-20 md:py-28">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, ease }}
                  className="max-w-3xl"
                >
                  <p className="mb-5 text-xs font-medium uppercase tracking-[0.2em] text-brand-cyan">
                    Propuesta {clientName ? `· ${clientName}` : ""}
                  </p>
                  <h1 className="text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl md:text-6xl">
                    {proposal.positioning || "Tu propuesta de RUN"}
                  </h1>
                  {proposal.summary && (
                    <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-muted">{proposal.summary}</p>
                  )}
                  {demo && (
                    <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
                      <a
                        href={demo.url}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-2 rounded-full bg-brand-cyan px-5 py-2.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
                      >
                        Ver la demo funcionando <span aria-hidden>→</span>
                      </a>
                      <span className="text-sm text-faint">
                        {demo.title ? `${demo.title} · ` : ""}Entorno de demostración con datos ficticios.
                      </span>
                    </div>
                  )}
                </motion.div>
              </div>
            </section>

            {/* 01 · OPORTUNIDAD */}
            {proposal.opportunities && proposal.opportunities.length > 0 && (
              <Section id="oportunidad" index="01" title="La oportunidad" kicker="Cómo leemos tu negocio">
                <OpportunityTable rows={proposal.opportunities} />
                {proposal.recommendation && (
                  <div className="mt-8 rounded-3xl border border-brand-cyan/25 bg-brand-cyan/[0.06] p-6 sm:p-8">
                    <p className="mb-2 flex items-center gap-2 text-sm font-medium text-brand-cyan">
                      <BoltIcon className="h-4 w-4" /> Nuestra recomendación
                    </p>
                    <p className="text-pretty text-[15px] leading-relaxed text-fg/90">{proposal.recommendation}</p>
                  </div>
                )}
              </Section>
            )}

            {/* 02 · PROPUESTA */}
            {proposal.phase1 && (
              <Section id="propuesta" index="02" title="Qué proponemos" kicker="Por dónde arrancamos">
                <div className="rounded-3xl border border-line bg-surface/40 p-6 sm:p-8">
                  <h3 className="font-display text-2xl font-semibold tracking-tight">{proposal.phase1.title}</h3>
                  {proposal.phase1.why && <p className="mt-2 text-muted">{proposal.phase1.why}</p>}
                  {proposal.phase1.scope?.length > 0 && (
                    <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                      {proposal.phase1.scope.map((s) => (
                        <li key={s} className="flex items-start gap-2 text-sm text-fg/90">
                          <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-cyan" /> {s}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {proposal.nextPhases && proposal.nextPhases.length > 0 && (
                  <div className="mt-6">
                    <p className="mb-3 text-xs font-medium uppercase tracking-[0.16em] text-faint">Próximas fases</p>
                    <div className="grid gap-4 sm:grid-cols-3">
                      {proposal.nextPhases.map((p, i) => (
                        <div key={i} className="rounded-2xl border border-line bg-surface/30 p-5">
                          <p className="font-medium">{p.title}</p>
                          <p className="mt-1 text-sm text-muted">{p.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Section>
            )}

            {/* Compat formato viejo: draft */}
            {!structured && proposal.draft && (
              <Section id="propuesta" index="·" title="La propuesta">
                <div className="whitespace-pre-wrap rounded-3xl border border-line bg-surface/40 p-6 text-[15px] leading-relaxed text-fg/90 sm:p-8">
                  {proposal.draft}
                </div>
              </Section>
            )}

            {/* 03 · ROADMAP */}
            {hasRoadmap && (
              <Section
                id="roadmap"
                index="03"
                title="El plan, etapa por etapa"
                kicker={`Cronograma de la Fase 1 · por ${proposal.roadmap!.unit}`}
              >
                <Timeline steps={proposal.roadmap!.steps} />
              </Section>
            )}

            {/* 04 · INVERSIÓN (interactivo) */}
            {structured && (
              <Section id="inversion" index={hasRoadmap ? "04" : "03"} title="La inversión" kicker="El presupuesto de la Fase 1">
                <InvestmentBuilder scenarios={proposal.scenarios!} warrantyMonths={proposal.warrantyMonths} />
              </Section>
            )}

            {/* 05 · CÓMO SE VERÍA */}
            {hasMockups && (
              <Section
                id="preview"
                index={String((hasRoadmap ? 4 : 3) + (structured ? 1 : 0)).padStart(2, "0")}
                title="Cómo se vería"
                kicker="Una primera visión navegable"
              >
                {preview!.interpretation && (
                  <p className="mb-6 max-w-2xl text-muted">{preview!.interpretation}</p>
                )}
                <div className="space-y-8">
                  {preview!.mockups.map((m, i) => (
                    <motion.div
                      key={`${m.title}-${i}`}
                      initial={{ opacity: 0, y: 24 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: "-60px" }}
                      transition={{ duration: 0.5, ease }}
                    >
                      <h3 className="font-display text-lg font-semibold tracking-tight">{m.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{m.description}</p>
                      {/* Los mockups son pantallas ilustrativas (iframe sandbox, sin lógica):
                          marcamos que son de ejemplo y no interactivas para que nadie
                          intente "usarlas" y crea que está roto. */}
                      <div className="relative mt-3 overflow-hidden rounded-2xl border border-line bg-white glow-violet">
                        <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-ink/85 px-3 py-1 text-[11px] font-medium text-white shadow-lg backdrop-blur">
                          ✨ Vista de ejemplo · no interactiva
                        </div>
                        <iframe
                          title={m.title}
                          sandbox=""
                          srcDoc={m.html}
                          className="pointer-events-none h-[620px] w-full select-none"
                          loading="lazy"
                        />
                      </div>
                    </motion.div>
                  ))}
                </div>
                <p className="mt-8 rounded-2xl border border-line bg-surface/30 p-4 text-xs leading-relaxed text-faint">
                  Las imágenes son representaciones conceptuales generadas con IA para visualizar el resultado esperado.
                  El producto final puede tener ajustes visuales, funcionales o técnicos durante el desarrollo.
                </p>
              </Section>
            )}

            {/* PRÓXIMOS PASOS + FEEDBACK */}
            <section className="border-t border-line">
              <div className="container-x py-14">
                <div className="mx-auto max-w-2xl">
                  <NextSteps />
                  <div className="mt-6 rounded-3xl border border-line bg-surface/30 p-6">
                    <p className="text-sm font-medium">¿Qué tan cerca está de lo que imaginabas?</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {Array.from({ length: 10 }).map((_, i) => {
                        const n = i + 1;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => saveFeedback(n, comments)}
                            className={cn(
                              "h-10 w-10 rounded-xl border text-sm font-medium tabular-nums transition-all",
                              rating === n
                                ? "border-transparent bg-gradient-to-br from-brand-cyan to-brand-violet text-ink"
                                : "border-line bg-ink/40 text-muted hover:border-line-strong hover:text-fg",
                            )}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                    <label className="mt-5 flex flex-col gap-1.5">
                      <span className="text-sm text-muted">Comentarios o ajustes (opcional)</span>
                      <textarea
                        value={comments}
                        onChange={(e) => setComments(e.target.value)}
                        onBlur={() => rating && saveFeedback(rating, comments)}
                        rows={3}
                        placeholder="¿Qué ajustarías?"
                        className="rounded-xl border border-line bg-surface/60 px-4 py-3 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-brand-blue/60 focus:bg-surface-2"
                      />
                    </label>
                    {saved && <p className="mt-2 text-sm text-emerald-400">Guardado ✓</p>}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

/** Tabla de oportunidades (desktop) / cards (mobile). */
function OpportunityTable({ rows }: { rows: Opportunity[] }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-3xl border border-line md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-surface/40 text-left text-xs uppercase tracking-wide text-faint">
              <th className="px-5 py-3 font-medium">Oportunidad</th>
              <th className="px-5 py-3 font-medium">Qué construiríamos</th>
              <th className="px-5 py-3 font-medium">Cómo genera ingresos</th>
              <th className="px-5 py-3 font-medium">Nuestra lectura</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-line/60 last:border-0 align-top">
                <td className="px-5 py-4 font-medium text-fg">{r.title}</td>
                <td className="px-5 py-4 text-muted">{r.build}</td>
                <td className="px-5 py-4 text-muted">{r.revenue}</td>
                <td className="px-5 py-4 text-fg/80">{r.read}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 md:hidden">
        {rows.map((r, i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface/40 p-5">
            <p className="font-medium text-fg">{r.title}</p>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label="Qué construiríamos" value={r.build} />
              <Row label="Cómo genera ingresos" value={r.revenue} />
              <Row label="Nuestra lectura" value={r.read} />
            </dl>
          </div>
        ))}
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-faint">{label}</dt>
      <dd className="text-muted">{value}</dd>
    </div>
  );
}

/** Timeline del roadmap: línea con etapas, cada una con su hito para el cliente. */
function Timeline({ steps }: { steps: RoadmapStep[] }) {
  return (
    <ol className="relative space-y-6 border-l border-line pl-6 sm:space-y-8">
      {steps.map((s, i) => (
        <motion.li
          key={i}
          initial={{ opacity: 0, x: -12 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: 0.4, ease, delay: i * 0.05 }}
          className="relative"
        >
          <span className="absolute -left-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-brand-cyan to-brand-violet ring-4 ring-ink" />
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-cyan">{s.period}</p>
          <h3 className="mt-1 font-display text-lg font-semibold tracking-tight">{s.title}</h3>
          {s.detail && <p className="mt-1 text-sm text-muted">{s.detail}</p>}
          <div className="mt-2 inline-flex items-start gap-2 rounded-xl border border-line bg-surface/40 px-3 py-2 text-sm">
            <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-cyan" />
            <span className="text-fg/90">
              <span className="text-faint">Ves: </span>
              {s.milestone}
            </span>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}

/** Una sola propuesta (la más completa): qué incluye + precio neto + IVA. */
function InvestmentBuilder({
  scenarios,
  warrantyMonths = 2,
}: {
  scenarios: Scenario[];
  warrantyMonths?: number;
}) {
  // Propuesta única: la más completa (recomendada, o la de mayor total).
  const scenario =
    scenarios.find((s) => s.recommended) ??
    [...scenarios].sort((a, b) => (b.total ?? 0) - (a.total ?? 0))[0];
  const total = scenario?.total ?? 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div>
        {/* Encabezado de la propuesta única */}
        {scenario && (
          <div className="rounded-3xl border border-brand-cyan/40 bg-brand-cyan/[0.06] p-5 ring-1 ring-brand-cyan/30">
            <p className="font-display text-xl font-semibold tracking-tight">{scenario.name}</p>
            {scenario.tagline && <p className="mt-1 text-sm text-muted">{scenario.tagline}</p>}
          </div>
        )}

        {/* Incluye todo */}
        {scenario && scenario.includes?.length ? (
          <div className="mt-5 rounded-2xl border border-line bg-surface/30 p-5">
            <p className="mb-3 text-sm font-medium">Incluye todo esto</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {scenario.includes.map((it) => (
                <li key={it} className="flex items-start gap-2 text-sm text-muted">
                  <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-cyan" /> {it}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Resumen pegajoso */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-3xl border border-line bg-surface/50 p-6">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-faint">Inversión</p>
          <p className="mt-1 font-display text-4xl font-semibold tabular-nums">{formatARS(total)}</p>
          <p className="mt-1 text-sm text-muted">+ IVA</p>
          <div className="my-5 h-px bg-line" />
          <ul className="space-y-2.5 text-sm text-muted">
            <li className="flex items-start gap-2">
              <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-cyan" />
              <span>50% al iniciar y 50% contra entrega de las credenciales.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-cyan" />
              <span>{warrantyMonths} {warrantyMonths === 1 ? "mes" : "meses"} de garantía incluidos.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-cyan" />
              <span>Mantenimiento mensual opcional.</span>
            </li>
          </ul>
          <p className="mt-5 text-xs text-faint">Precio cerrado por la Fase 1. Sin costos ocultos.</p>
        </div>
      </div>
    </div>
  );
}

function NextSteps() {
  return (
    <div className="rounded-3xl border border-brand-cyan/25 bg-brand-cyan/[0.06] p-6">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-cyan to-brand-violet text-ink">
          <BoltIcon className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <div>
          <p className="font-display text-lg font-semibold tracking-tight">Próximos pasos</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Revisá la propuesta con calma. Cuando quieras, coordinamos para{" "}
            <span className="text-fg">ajustar el alcance y arrancar con la primera etapa</span>.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Escribinos a{" "}
            <a href={`mailto:${SITE.email}`} className="inline-flex items-center gap-1.5 font-medium text-brand-cyan hover:underline">
              <MailIcon className="h-4 w-4" />
              {SITE.email}
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

function Contact() {
  return (
    <div className="mx-auto mt-6 max-w-md text-center text-sm text-muted">
      ¿Dudas?{" "}
      <a href={`mailto:${SITE.email}`} className="font-medium text-brand-cyan hover:underline">
        {SITE.email}
      </a>
    </div>
  );
}

function Section({
  id,
  index,
  title,
  kicker,
  children,
}: {
  id: string;
  index: string;
  title: string;
  kicker?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 border-b border-line">
      <div className="container-x py-14 md:py-20">
        <div className="mb-8 flex items-baseline gap-4">
          <span className="font-display text-sm font-semibold tabular-nums text-brand-cyan">{index}</span>
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
            {kicker && <p className="mt-1 text-sm text-muted">{kicker}</p>}
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

function Centered({ title, text, spinner }: { title: string; text: string; spinner?: boolean }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      {spinner && (
        <div className="mx-auto mb-5 h-1 w-44 overflow-hidden rounded-full bg-fg/[0.06]">
          <motion.div
            className="h-full w-1/3 rounded-full bg-gradient-to-r from-brand-cyan to-brand-violet"
            animate={{ x: ["-100%", "300%"] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      )}
      <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-pretty text-sm text-muted">{text}</p>
    </div>
  );
}
