"use client";

import { useState } from "react";
import { Roboto, Roboto_Condensed, Roboto_Mono } from "next/font/google";
import { RunWordmarkSvg } from "@/components/marketing/RunWordmarkSvg";
import { SITE } from "@/lib/content";
import s from "./PilotProposal.module.css";

const sans = Roboto({ subsets: ["latin"], weight: ["400", "500"], variable: "--pp-sans", display: "swap" });
const cond = Roboto_Condensed({ subsets: ["latin"], weight: ["400"], variable: "--pp-cond", display: "swap" });
const mono = Roboto_Mono({ subsets: ["latin"], weight: ["400"], variable: "--pp-mono", display: "swap" });

/**
 * Plantilla "piloto": propuesta con precio en la moneda que indique el JSON y prueba
 * sobre datos reales del cliente. Se activa con `proposal.template === "pilot"`.
 * Dirección visual: Refero, "Ciridae — blueprints and embers".
 */
export type PilotContent = {
  hero: { image: string; title: string[]; text: string };
  need: { statement: string; items: { k: string; v: string }[] };
  test: { title: string; text: string; before: string; after: string; caption: string; stats: { n: string; l: string }[]; note: string };
  limits: { title: string; rows: { part: string; level: "si" | "parte" | "no"; label: string; detail: string }[]; warning: { title: string; text: string } };
  engine: { title: string; text: string; steps: { t: string; d: string }[]; note: string };
  pilot: { title: string; text: string; now: string[]; later: string[]; goal: string; after: string };
  price: { amount: string; tax: string; caption: string; terms: string[] };
  needs: { title: string; text: string; items: string[] };
  next: string;
};

/** Comparador arrastrable: escaneo original contra lo que detectó el programa. */
function Compare({ before, after }: { before: string; after: string }) {
  const [x, setX] = useState(50);
  return (
    <div className={s.compare} style={{ "--x": `${x}%` } as React.CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="Caños detectados por el programa, en naranja" loading="lazy" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt="Escaneo original de la planta" loading="lazy" className={s.before} />
      <span className={s.tagL}>Tu escaneo</span>
      <span className={s.tagR}>Lo que detectó</span>
      <span className={s.handle} aria-hidden><i>‹ ›</i></span>
      <input type="range" min={0} max={100} value={x} onChange={(e) => setX(+e.target.value)} aria-label="Mover para comparar el escaneo con lo detectado" />
    </div>
  );
}

export function PilotProposal({ c, name, demoUrl }: { c: PilotContent; name: string | null; demoUrl?: string | null }) {
  const mail = `mailto:${SITE.email}?subject=${encodeURIComponent("Propuesta piloto" + (name ? ` · ${name}` : ""))}`;
  return (
    <div id="top" className={`${s.root} ${sans.variable} ${cond.variable} ${mono.variable}`}>
      <section className={s.hero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.hero.image} alt="" className={s.heroImg} />
        <header className={s.nav}>
          <a href="#top" aria-label="RUN, inicio de la propuesta"><RunWordmarkSvg style={{ height: 22, width: "auto" }} /></a>
          <nav>
            <a href="#prueba">La prueba</a><a href="#motor">El motor</a><a href="#piloto">El piloto</a><a href="#inversion">Inversión</a>
          </nav>
          <a className={s.pill} href={mail}>Escribinos</a>
        </header>
        <div className={s.heroText}>
          <p className={s.label}>Propuesta{name ? ` para ${name}` : ""}</p>
          <h1>{c.hero.title.map((l) => <span key={l}>{l}</span>)}</h1>
          <p className={s.lead}>{c.hero.text}</p>
          <div className={s.actions}>
            <a className={s.cta} href="#prueba">Ver la prueba con tu planta</a>
            {demoUrl && <a className={s.pill} href={demoUrl} target="_blank" rel="noopener">Abrir la demo</a>}
          </div>
        </div>
      </section>

      <section className={s.paper}><div className={s.shell}>
        <p className={s.label}>Qué entendimos</p>
        <p className={s.statement}>{c.need.statement}</p>
        <dl className={s.needs}>{c.need.items.map((i) => <div key={i.k}><dt>{i.k}</dt><dd>{i.v}</dd></div>)}</dl>
      </div></section>

      <section id="prueba" className={s.parch}><div className={s.shell}>
        <div className={s.pair}><div><p className={s.label}>01 · La prueba</p><h2>{c.test.title}</h2></div><p>{c.test.text}</p></div>
        <Compare before={c.test.before} after={c.test.after} />
        <p className={s.caption}>{c.test.caption}</p>
        <dl className={s.stats}>{c.test.stats.map((i) => <div key={i.l}><dt>{i.n}</dt><dd>{i.l}</dd></div>)}</dl>
        <p className={s.note}>{c.test.note}</p>
      </div></section>

      <section className={s.paper}><div className={s.shell}>
        <p className={s.label}>02 · Qué se puede y qué no</p><h2>{c.limits.title}</h2>
        <ul className={s.limits}>{c.limits.rows.map((r) => (
          <li key={r.part}><b>{r.part}</b><span className={s[r.level]}>{r.label}</span><p>{r.detail}</p></li>
        ))}</ul>
        <aside className={s.warn}><b>{c.limits.warning.title}</b><p>{c.limits.warning.text}</p></aside>
      </div></section>

      <section id="motor" className={s.parch}><div className={s.shell}>
        <div className={s.pair}><div><p className={s.label}>03 · El motor completo</p><h2>{c.engine.title}</h2></div><p>{c.engine.text}</p></div>
        <ol className={s.steps}>{c.engine.steps.map((i) => <li key={i.t}><h3>{i.t}</h3><p>{i.d}</p></li>)}</ol>
        <p className={s.note}>{c.engine.note}</p>
      </div></section>

      <section id="piloto" className={s.paper}><div className={s.shell}>
        <div className={s.pair}><div><p className={s.label}>04 · El piloto</p><h2>{c.pilot.title}</h2></div><p>{c.pilot.text}</p></div>
        <div className={s.split}>
          <div className={s.now}><p className={s.label}>En el piloto</p><ul>{c.pilot.now.map((i) => <li key={i}>{i}</li>)}</ul></div>
          <div><p className={s.label}>Después, en el motor completo</p><ul>{c.pilot.later.map((i) => <li key={i}>{i}</li>)}</ul></div>
        </div>
        <p className={s.goal}><b>Meta del piloto: </b>{c.pilot.goal}</p>
        <p className={s.note}>{c.pilot.after}</p>
      </div></section>

      <section id="inversion" className={s.parch}><div className={`${s.shell} ${s.price}`}>
        <div><p className={s.label}>05 · Inversión</p><p className={s.amount}>{c.price.amount}<small>{c.price.tax}</small></p><p>{c.price.caption}</p></div>
        <ul>{c.price.terms.map((i) => <li key={i}>{i}</li>)}</ul>
      </div></section>

      <section className={s.paper}><div className={s.shell}>
        <div className={s.pair}><div><p className={s.label}>06 · Para arrancar</p><h2>{c.needs.title}</h2></div><p>{c.needs.text}</p></div>
        <ol className={s.checks}>{c.needs.items.map((i) => <li key={i}>{i}</li>)}</ol>
      </div></section>

      <footer className={s.end}>
        <RunWordmarkSvg style={{ height: 34, width: "auto" }} />
        <p className={s.invite}>{c.next}</p>
        <div className={s.actions}><a className={s.cta} href={mail}>Coordinar la reunión</a><a className={s.pill} href="#top">Volver arriba</a></div>
        <a className={s.mail} href={mail}>{SITE.email}</a>
      </footer>
    </div>
  );
}
