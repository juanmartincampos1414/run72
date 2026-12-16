"use client";

import { useEffect, useRef } from "react";

/**
 * Visual animado del hero de la propuesta. Es un MOTOR de efectos: cada rubro
 * tiene su "painter" (ECG médico, knight's tour de ajedrez, …) y el lead elige
 * cuál con `variant` (desde `leads.brand.heroVariant`). Todos comparten el mismo
 * armazón de canvas: DPR-aware, pausa con la pestaña oculta, respeta
 * prefers-reduced-motion y usa la paleta del cliente. `seed` lo hace único por
 * lead. Para sumar un rubro nuevo, agregá un painter al registro PAINTERS.
 *
 * Vara (ver lib/preview-design.ts): tiene que DESLUMBRAR en 2 segundos. Nunca
 * bajar la calidad de estos efectos.
 */
export type HeroVariant = "ecg" | "chess" | "red" | "calculo" | "barrio" | "berisso" | "frio" | "planos";

const RUN_PALETTE: [number, number, number][] = [
  [56, 189, 248], // brand-cyan  #38bdf8
  [99, 102, 241], // brand-blue  #6366f1
  [168, 85, 247], // brand-violet #a855f7
];

type RGB = [number, number, number];
type PainterCtx = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  colors: RGB[];
  seed: number;
};
/** Un painter recibe el contexto ya dimensionado y devuelve un draw(timeSec). */
type HeroPainter = (p: PainterCtx) => (time: number) => void;

/** RNG determinístico por seed (mulberry32) para que el patrón sea único y estable por lead. */
function makeRng(seed: number) {
  let a = Math.floor(seed * 1000) + 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ─────────────────────────── ECG / salud ─────────────────────────── */

/** Complejo ECG (PQRST) para una fase ph en [0,1) por latido. */
function ecg(ph: number): number {
  const g = (mu: number, sig: number) => Math.exp(-((ph - mu) * (ph - mu)) / (2 * sig * sig));
  let v = 0;
  v += 0.14 * g(0.14, 0.018); // P
  v -= 0.16 * g(0.255, 0.007); // Q
  v += 1.0 * g(0.285, 0.008); // R (pico)
  v -= 0.26 * g(0.315, 0.008); // S
  v += 0.3 * g(0.56, 0.032); // T
  return v;
}

const ecgPainter: HeroPainter = ({ ctx, w, h, colors, seed }) => {
  type Trace = { y: number; amp: number; beat: number; speed: number; phase: number; c: RGB };
  const n = w < 640 ? 2 : 3;
  const traces: Trace[] = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return {
      y: h * (0.3 + 0.42 * t),
      amp: h * (0.17 - 0.03 * i),
      beat: 230 + i * 46 + (seed % 3) * 14,
      speed: 0.05 + i * 0.012,
      phase: (seed * 0.37 + i * 0.3) % 1,
      c: colors[i % colors.length],
    };
  });

  function grid() {
    const [r, g, b] = colors[1] ?? colors[0];
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${r},${g},${b},0.045)`;
    const gap = 30;
    ctx.beginPath();
    for (let x = 0; x <= w; x += gap) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y <= h; y += gap) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  function drawTrace(tr: Trace, time: number) {
    const [r, g, b] = tr.c;
    const off = tr.phase + time * tr.speed;
    const stepPx = 3;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = `rgba(${r},${g},${b},0.9)`;
    ctx.shadowBlur = 14;

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.04)`);
    grad.addColorStop(0.65, `rgba(${r},${g},${b},0.5)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0.95)`);
    ctx.strokeStyle = grad;

    ctx.beginPath();
    let headY = tr.y;
    for (let x = 0; x <= w; x += stepPx) {
      const ph = (x / tr.beat + off) % 1;
      const y = tr.y - ecg(((ph % 1) + 1) % 1) * tr.amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      headY = y;
    }
    ctx.stroke();

    ctx.shadowBlur = 22;
    ctx.fillStyle = `rgba(${r},${g},${b},1)`;
    ctx.beginPath();
    ctx.arc(w - 2, headY, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  return (time: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050505";
    ctx.fillRect(0, 0, w, h);
    grid();
    for (const tr of traces) drawTrace(tr, time);
  };
};

/* ───────────────────────── Ajedrez / knight's tour ───────────────────────── */

const KNIGHT_MOVES: [number, number][] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

/**
 * Recorrido del caballo con la heurística de Warnsdorff (siempre al casillero
 * con menos salidas) → tiende a cubrir todo el tablero y "se ve pensado".
 * Devuelve la secuencia de celdas [col,row].
 */
function knightTour(cols: number, rows: number, sc: number, sr: number, rand: () => number) {
  const key = (c: number, r: number) => r * cols + c;
  const visited = new Uint8Array(cols * rows);
  const path: [number, number][] = [[sc, sr]];
  visited[key(sc, sr)] = 1;
  let c = sc;
  let r = sr;
  const onward = (cc: number, rr: number) => {
    let n = 0;
    for (const [dc, dr] of KNIGHT_MOVES) {
      const nc = cc + dc;
      const nr = rr + dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && !visited[key(nc, nr)]) n++;
    }
    return n;
  };
  for (let step = 0; step < cols * rows - 1; step++) {
    const cands: [number, number, number][] = [];
    for (const [dc, dr] of KNIGHT_MOVES) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && !visited[key(nc, nr)]) {
        cands.push([nc, nr, onward(nc, nr)]);
      }
    }
    if (cands.length === 0) break;
    // Warnsdorff + un toque de azar para desempatar (patrón único por seed).
    cands.sort((a, b) => a[2] - b[2] || rand() - 0.5);
    const [nc, nr] = cands[0];
    visited[key(nc, nr)] = 1;
    path.push([nc, nr]);
    c = nc;
    r = nr;
  }
  return path;
}

const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const chessPainter: HeroPainter = ({ ctx, w, h, colors, seed }) => {
  const rand = makeRng(seed + 7.13);
  // Tablero que llena el canvas (casilleros cuadrados, con desborde suave en los bordes).
  const cell = Math.max(44, Math.min(w, h) / 6.2);
  const cols = Math.ceil(w / cell) + 1;
  const rows = Math.ceil(h / cell) + 1;
  const offX = (w - cols * cell) / 2;
  const offY = (h - rows * cell) / 2;
  const cx = (c: number) => offX + (c + 0.5) * cell;
  const cy = (r: number) => offY + (r + 0.5) * cell;

  type Knight = { path: [number, number][]; speed: number; phase: number; c: RGB; trail: number };
  const n = w < 640 ? 2 : 3;
  const knights: Knight[] = Array.from({ length: n }, (_, i) => {
    const sc = Math.floor(rand() * cols);
    const sr = Math.floor(rand() * rows);
    return {
      path: knightTour(cols, rows, sc, sr, makeRng(seed + i * 2.7 + 1)),
      speed: 0.62 + i * 0.1, // saltos por segundo
      phase: rand() * 40,
      c: colors[i % colors.length],
      trail: 7 + i, // cuántos saltos dibuja la cola
    };
  });

  function board() {
    // Casilleros alternos muy tenues + líneas de grilla sutiles → lee "tablero".
    const [r, g, b] = colors[1] ?? colors[0];
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        if ((rr + cc) % 2 === 0) {
          ctx.fillStyle = `rgba(${r},${g},${b},0.028)`;
          ctx.fillRect(offX + cc * cell, offY + rr * cell, cell, cell);
        }
      }
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${r},${g},${b},0.05)`;
    ctx.beginPath();
    for (let cc = 0; cc <= cols; cc++) {
      const x = offX + cc * cell;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let rr = 0; rr <= rows; rr++) {
      const y = offY + rr * cell;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  function drawKnight(k: Knight, time: number) {
    const len = k.path.length;
    if (len < 2) return;
    const [r, g, b] = k.c;
    const prog = (time + k.phase) * k.speed; // saltos recorridos (continuo)
    const headIdx = Math.floor(prog);
    const frac = smoother(prog - headIdx);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = `rgba(${r},${g},${b},0.9)`;

    // Cola: segmentos ya recorridos (líneas centro-a-centro, estilo "tour diagram"),
    // con opacidad que decae hacia atrás.
    const start = Math.max(0, headIdx - k.trail);
    for (let i = start; i < headIdx; i++) {
      const a = k.path[(i) % len];
      const bcell = k.path[(i + 1) % len];
      // más viejo = más tenue; el segmento junto al head casi lleno.
      const age = (i - start) / Math.max(1, headIdx - start); // 0 viejo → 1 nuevo
      const alpha = 0.1 + 0.62 * age;
      ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.lineWidth = 1.4 + 1.4 * age;
      ctx.shadowBlur = 6 + 8 * age;
      ctx.beginPath();
      ctx.moveTo(cx(a[0]), cy(a[1]));
      ctx.lineTo(cx(bcell[0]), cy(bcell[1]));
      ctx.stroke();
      // Nodo en el casillero visitado.
      ctx.fillStyle = `rgba(${r},${g},${b},${0.25 + 0.5 * age})`;
      ctx.beginPath();
      ctx.arc(cx(a[0]), cy(a[1]), 1.6 + 1.4 * age, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tramo en curso: del último visitado al próximo, con el caballo "saltando"
    // (pequeño arco parabólico sobre la línea recta entre centros).
    const from = k.path[headIdx % len];
    const to = k.path[(headIdx + 1) % len];
    const fx = cx(from[0]);
    const fy = cy(from[1]);
    const tx = cx(to[0]);
    const ty = cy(to[1]);
    const hopX = fx + (tx - fx) * frac;
    const hopY = fy + (ty - fy) * frac - Math.sin(frac * Math.PI) * cell * 0.3;

    ctx.strokeStyle = `rgba(${r},${g},${b},0.85)`;
    ctx.lineWidth = 2.6;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(hopX, hopY);
    ctx.stroke();

    // Halo del caballo (resplandor suave debajo de la figura).
    ctx.shadowBlur = 28;
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = `rgba(${r},${g},${b},1)`;
    ctx.beginPath();
    ctx.arc(hopX, hopY, cell * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // LA FIGURA DEL CABALLO (glifo ♞), bien visible: pasada con color de marca
    // + glow, y un núcleo claro encima para que lea como una pieza iluminada.
    ctx.globalCompositeOperation = "source-over";
    const gsz = cell * 0.66;
    ctx.font = `600 ${gsz}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = `rgba(${r},${g},${b},0.95)`;
    ctx.shadowBlur = 22;
    ctx.fillStyle = `rgba(${r},${g},${b},1)`;
    ctx.fillText("♞", hopX, hopY);
    ctx.shadowBlur = 6;
    ctx.fillStyle = "rgba(255,250,240,0.95)";
    ctx.fillText("♞", hopX, hopY);

    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  return (time: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050505";
    ctx.fillRect(0, 0, w, h);
    board();
    for (const k of knights) drawKnight(k, time);
  };
};

/* ───────────────────────── Red / multinivel ───────────────────────── */

type NetNode = { depth: number; x: number; y: number; parent: number; c: RGB };

/**
 * Red de referidos que crece hacia la derecha en 6 niveles descendentes: un
 * nodo raíz y ramas que se abren por nivel, aristas curvas con partículas
 * (PV que fluye por la organización) y una ONDA de activación que barre los
 * niveles 0→6 en loop (la red "se enciende" de la raíz hacia afuera).
 * Para rubros de red / multinivel / referidos / comunidad.
 */
const redPainter: HeroPainter = ({ ctx, w, h, colors, seed }) => {
  const rand = makeRng(seed + 3.91);
  const DEPTH = 6; // niveles descendentes
  const marginX = Math.max(40, w * 0.08);
  const colGap = (w - marginX * 1.4) / DEPTH;
  const xAt = (d: number) => marginX + d * colGap;

  // Árbol: raíz (depth 0) + 6 niveles, con tope de nodos por performance.
  const nodes: NetNode[] = [];
  const kids: number[][] = [];
  function add(depth: number, parent: number, c: RGB) {
    const id = nodes.length;
    nodes.push({ depth, x: xAt(depth), y: 0, parent, c });
    kids.push([]);
    if (parent >= 0) kids[parent].push(id);
    return id;
  }
  const root = add(0, -1, colors[0]);
  let frontier = [root];
  const MAX = w < 640 ? 46 : 82;
  for (let d = 1; d <= DEPTH; d++) {
    const next: number[] = [];
    for (const p of frontier) {
      if (nodes.length >= MAX) break;
      const base = d <= 2 ? 3 : d <= 4 ? 2 : 1; // ramifica más arriba del árbol
      const k = Math.max(1, base - (rand() < 0.3 ? 1 : 0));
      for (let i = 0; i < k && nodes.length < MAX; i++) {
        next.push(add(d, p, colors[d % colors.length]));
      }
    }
    frontier = next;
    if (frontier.length === 0) break;
  }

  // Layout tidy-tree: cada nodo reparte SU banda vertical entre sus hijos → la red
  // se abre en abanico de la raíz hacia afuera y las hojas cubren todo el alto.
  function layout(id: number, y0: number, y1: number) {
    nodes[id].y = h * (0.1 + 0.8 * ((y0 + y1) / 2));
    const ch = kids[id];
    if (!ch.length) return;
    const span = (y1 - y0) / ch.length;
    ch.forEach((c, i) => layout(c, y0 + i * span, y0 + (i + 1) * span));
  }
  layout(root, 0, 1);

  const edges = nodes
    .map((_, i) => i)
    .filter((i) => nodes[i].parent >= 0)
    .map((i) => ({ a: nodes[i].parent, b: i, seed: rand() }));

  const T = 4.2; // período de la onda de activación (seg)
  function activation(depth: number, time: number) {
    const front = ((time % T) / T) * (DEPTH + 1.2);
    const d = depth - front;
    if (d > 0.4) return 0.22; // el frente aún no llegó a este nivel
    const x = -d; // 0 en el frente, crece hacia atrás (cola encendida)
    return 0.22 + 0.78 * Math.exp(-((x / 1.15) * (x / 1.15)));
  }

  return (time: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050505";
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    for (const e of edges) {
      const a = nodes[e.a];
      const b = nodes[e.b];
      const [r, g, bl] = b.c;
      const act = Math.max(activation(a.depth, time), activation(b.depth, time));
      const mx = (a.x + b.x) / 2;
      ctx.strokeStyle = `rgba(${r},${g},${bl},${0.1 + 0.5 * act})`;
      ctx.lineWidth = 1.1 + 1.7 * act;
      ctx.shadowColor = `rgba(${r},${g},${bl},0.8)`;
      ctx.shadowBlur = 6 + 12 * act;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
      ctx.stroke();

      // Partícula de PV fluyendo por la arista hacia el siguiente nivel.
      const t = (time * 0.45 + e.seed) % 1;
      const mt = 1 - t;
      const px = mt * mt * mt * a.x + 3 * mt * mt * t * mx + 3 * mt * t * t * mx + t * t * t * b.x;
      const py = mt * mt * mt * a.y + 3 * mt * mt * t * a.y + 3 * mt * t * t * b.y + t * t * t * b.y;
      ctx.shadowBlur = 10;
      ctx.fillStyle = `rgba(${r},${g},${bl},${0.45 + 0.4 * act})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const [r, g, bl] = nd.c;
      const act = activation(nd.depth, time);
      const rad = (i === 0 ? 6.5 : 3.0 - nd.depth * 0.14) + 2.6 * act;
      ctx.shadowColor = `rgba(${r},${g},${bl},0.95)`;
      ctx.shadowBlur = 10 + 22 * act;
      ctx.fillStyle = `rgba(${r},${g},${bl},${0.5 + 0.5 * act})`;
      ctx.beginPath();
      ctx.arc(nd.x, nd.y, Math.max(1, rad), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(255,252,245,${0.45 + 0.5 * act})`;
      ctx.beginPath();
      ctx.arc(nd.x, nd.y, Math.max(0.8, rad * 0.38), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;
  };
};

/* ─────────────────────── Cálculo / educación ─────────────────────── */

/**
 * Hoja cuadriculada con ejes donde se TRAZAN funciones con una pluma de luz;
 * bajo una curva se llena la integral con sumas de Riemann que se van afinando y
 * sobre otra corre la recta tangente (la derivada). Cada ciclo cambia de funciones.
 * Para educación / apoyo académico (ej lead "HQ Universitario").
 */
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const calculoPainter: HeroPainter = ({ ctx, w, h, colors, seed }) => {
  const lum = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  // Curva principal = color primario del cliente; la segunda, el más luminoso del resto.
  const cA = colors[0];
  const cB = [...colors.slice(1)].sort((a, b) => lum(b) - lum(a))[0] ?? colors[0];
  const dim = [...colors].sort((a, b) => lum(a) - lum(b))[0];
  const rand = makeRng(seed + 7);

  // El texto del hero vive a la izquierda (tapado por un degradé): el gráfico
  // ocupa la mitad derecha en desktop y todo el ancho en mobile.
  const wide = w >= 760;
  const ox = wide ? w * (0.46 + rand() * 0.04) : w * 0.14; // origen de los ejes
  const oy = h * 0.6;
  const unit = wide ? Math.min((w - ox) / 5.6, h / 3.6) : Math.min(w / 6.5, h / 4.2); // px por unidad
  const toX = (u: number) => ox + u * unit;
  const toY = (v: number) => oy - v * unit;
  const uMax = (w - ox) / unit;
  const uMin = Math.max(-ox / unit, -1.4);

  // Familias de funciones (se elige un par por ciclo).
  type Fn = { f: (u: number) => number; d: (u: number) => number };
  const fams: Fn[] = [
    { f: (u) => 1.25 * Math.sin(u * 0.9) * Math.exp(-0.04 * u * u) + 0.35, d: (u) => 1.25 * Math.exp(-0.04 * u * u) * (0.9 * Math.cos(0.9 * u) - 0.08 * u * Math.sin(0.9 * u)) },
    { f: (u) => 1.9 * Math.exp(-((u - 3.2) ** 2) / 2.2) - 0.25, d: (u) => 1.9 * Math.exp(-((u - 3.2) ** 2) / 2.2) * (-(u - 3.2) / 1.1) },
    { f: (u) => 0.09 * (u - 1) * (u - 4) * (u - 6.5) + 0.4, d: (u) => 0.09 * ((u - 4) * (u - 6.5) + (u - 1) * (u - 6.5) + (u - 1) * (u - 4)) },
    { f: (u) => 0.55 * Math.log(1 + u * u) - 0.6, d: (u) => (0.55 * 2 * u) / (1 + u * u) },
    { f: (u) => 1.1 * Math.cos(u * 0.7 + 1) + 0.2 * u - 0.4, d: (u) => -0.77 * Math.sin(u * 0.7 + 1) + 0.2 },
  ];

  const CYCLE = 10;
  const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  function paper() {
    const [r, g, b] = dim;
    const tint = (a: number) => `rgba(${Math.max(r, 70)},${Math.max(g, 90)},${Math.max(b, 140)},${a})`;
    ctx.lineWidth = 1;
    const gap = unit / 4;
    ctx.strokeStyle = tint(0.05);
    ctx.beginPath();
    for (let x = ox % gap; x <= w; x += gap) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = oy % gap; y <= h; y += gap) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    ctx.strokeStyle = tint(0.1);
    ctx.beginPath();
    for (let x = ox % unit; x <= w; x += unit) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = oy % unit; y <= h; y += unit) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    // ejes
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, oy); ctx.lineTo(w, oy);
    ctx.moveTo(ox, 0); ctx.lineTo(ox, h);
    ctx.stroke();
  }

  function curve(fn: Fn, c: RGB, head: number, alpha: number) {
    const uEnd = uMin + (uMax - uMin) * head;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 2.8;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = rgba(c, 0.9 * alpha);
    ctx.shadowBlur = 18;
    const grad = ctx.createLinearGradient(toX(uMin), 0, toX(uEnd), 0);
    grad.addColorStop(0, rgba(c, 0.15 * alpha));
    grad.addColorStop(0.7, rgba(c, 0.55 * alpha));
    grad.addColorStop(1, rgba(c, 1 * alpha));
    ctx.strokeStyle = grad;
    ctx.beginPath();
    const step = 3 / unit;
    for (let u = uMin; u <= uEnd; u += step) {
      const x = toX(u), y = toY(fn.f(u));
      if (u === uMin) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    if (head < 1) {
      // pluma de luz
      ctx.shadowBlur = 26;
      ctx.fillStyle = rgba(c, alpha);
      ctx.beginPath();
      ctx.arc(toX(uEnd), toY(fn.f(uEnd)), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  function riemann(fn: Fn, c: RGB, a: number, b: number, prog: number, alpha: number) {
    // Las barras se afinan: 6 → 12 → 24 rectángulos mientras avanza.
    const n = prog < 0.4 ? 6 : prog < 0.75 ? 12 : 24;
    const dx = (b - a) / n;
    const shown = Math.ceil(n * Math.min(1, prog * 2.2));
    for (let i = 0; i < shown; i++) {
      const u = a + i * dx;
      const v = fn.f(u + dx / 2);
      const x0 = toX(u), x1 = toX(u + dx);
      const y = toY(v);
      const top = Math.min(y, oy), bot = Math.max(y, oy);
      const g = ctx.createLinearGradient(0, top, 0, bot);
      g.addColorStop(0, rgba(c, 0.32 * alpha));
      g.addColorStop(1, rgba(c, 0.04 * alpha));
      ctx.fillStyle = g;
      ctx.fillRect(x0 + 0.6, top, x1 - x0 - 1.2, bot - top);
      ctx.strokeStyle = rgba(c, 0.35 * alpha);
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 0.6, top, x1 - x0 - 1.2, bot - top);
    }
  }

  function tangent(fn: Fn, c: RGB, u: number, alpha: number) {
    const y = fn.f(u), m = fn.d(u);
    const L = 1.6;
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = rgba([255, 255, 255], 0.55 * alpha);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(toX(u - L), toY(y - m * L));
    ctx.lineTo(toX(u + L), toY(y + m * L));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowColor = rgba(c, alpha);
    ctx.shadowBlur = 20;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(toX(u), toY(y), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  return (time: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050608";
    ctx.fillRect(0, 0, w, h);
    paper();

    const k = Math.floor(time / CYCLE);
    const p = (time % CYCLE) / CYCLE;
    const f1 = fams[(k * 2 + Math.floor(seed)) % fams.length];
    const f2 = fams[(k * 2 + 1 + Math.floor(seed)) % fams.length];
    const fade = 1 - smooth((p - 0.86) / 0.14); // se desvanece al final del ciclo

    // 1) se trazan las dos curvas
    const h1 = smooth(p / 0.42);
    const h2 = smooth((p - 0.08) / 0.42);
    // 2) integral (Riemann) bajo la curva 1
    const ra = Math.max(uMin + 0.6, 0.4), rb = Math.min(uMax - 0.6, ra + 3.6);
    if (p > 0.3) riemann(f1, cA, ra, rb, smooth((p - 0.3) / 0.45), fade);
    curve(f1, cA, h1, fade);
    if (h2 > 0) curve(f2, cB, h2, 0.85 * fade);
    // 3) tangente que recorre la curva 2
    if (p > 0.48) {
      const t = smooth((p - 0.48) / 0.38);
      tangent(f2, cB, uMin + 0.8 + (uMax - uMin - 1.6) * t, fade);
    }
  };
};

/* ─────────────────────── Barrio / logística local ─────────────────────── */

/**
 * Plano de una ciudad chica visto desde arriba: manzanas tenues, un río que la
 * bordea, comercios (acento) y casas (medio) como nodos. Repartos que salen de
 * un comercio y recorren las calles en L hasta una casa, dejando una estela de
 * luz; al llegar, la casa "late" con un anillo. Todo es función del tiempo
 * (sin estado): cada viaje se deriva del seed + índice + ciclo.
 * Para marketplaces de proximidad, delivery, logística urbana (ej lead CERCA).
 */
const barrioPainter: HeroPainter = ({ ctx, w, h, colors, seed }) => {
  const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const cMain = colors[0];
  const cMid = colors[1] ?? colors[0];
  const cAcc = colors[2] ?? colors[0];
  const rng = makeRng(seed + 7);

  const cell = w < 640 ? 38 : 48;
  const cols = Math.ceil(w / cell) + 1;
  const rows = Math.ceil(h / cell) + 1;
  const ox = (w - (cols - 1) * cell) / 2;
  const oy = (h - (rows - 1) * cell) / 2;
  const P = (i: number, j: number) => ({ x: ox + i * cell, y: oy + j * cell });

  // Río: banda curva que cruza la esquina superior derecha.
  const riverY = (x: number) => h * 0.08 + (x / w) * h * 0.34 + Math.sin(x / 90 + seed) * 10;
  const inRiver = (x: number, y: number) => y < riverY(x) - 6;

  // Manzanas "construidas" (relleno tenue) y nodos.
  const blocks: { x: number; y: number; a: number }[] = [];
  for (let i = 0; i < cols - 1; i++)
    for (let j = 0; j < rows - 1; j++) {
      const p = P(i, j);
      if (inRiver(p.x + cell / 2, p.y + cell / 2)) continue;
      if (rng() < 0.62) blocks.push({ x: p.x, y: p.y, a: 0.03 + rng() * 0.05 });
    }

  type Node = { i: number; j: number };
  const freeNode = (): Node => {
    for (let t = 0; t < 40; t++) {
      const n = { i: 1 + Math.floor(rng() * (cols - 2)), j: 1 + Math.floor(rng() * (rows - 2)) };
      const p = P(n.i, n.j);
      if (!inRiver(p.x, p.y) && p.x > 8 && p.x < w - 8 && p.y > 8 && p.y < h - 8) return n;
    }
    return { i: Math.floor(cols / 2), j: Math.floor(rows / 2) };
  };
  const shops: Node[] = Array.from({ length: w < 640 ? 6 : 10 }, freeNode);
  const homes: Node[] = Array.from({ length: w < 640 ? 12 : 22 }, freeNode);

  // Viajes concurrentes: cada "carril" k tiene su período; el ciclo c define origen/destino.
  const LANES = w < 640 ? 4 : 7;
  const lanePeriod = Array.from({ length: LANES }, (_, k) => 5.5 + ((k * 1.7 + seed) % 3.2));
  const laneOffset = Array.from({ length: LANES }, (_, k) => (k * 0.37 + seed * 0.11) % 1);

  function trip(k: number, c: number) {
    const r = makeRng(seed * 31 + k * 977 + c * 131);
    const s = shops[Math.floor(r() * shops.length)];
    const d = homes[Math.floor(r() * homes.length)];
    const horizFirst = r() < 0.5;
    const a = P(s.i, s.j);
    const b = P(d.i, d.j);
    const m = horizFirst ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    const l1 = Math.hypot(m.x - a.x, m.y - a.y);
    const l2 = Math.hypot(b.x - m.x, b.y - m.y);
    return { a, m, b, l1, l2, len: l1 + l2 || 1, color: r() < 0.5 ? cMain : cAcc };
  }
  const at = (t: ReturnType<typeof trip>, u: number) => {
    const dist = u * t.len;
    if (dist <= t.l1) {
      const k = t.l1 ? dist / t.l1 : 1;
      return { x: t.a.x + (t.m.x - t.a.x) * k, y: t.a.y + (t.m.y - t.a.y) * k };
    }
    const k = t.l2 ? (dist - t.l1) / t.l2 : 1;
    return { x: t.m.x + (t.b.x - t.m.x) * k, y: t.m.y + (t.b.y - t.m.y) * k };
  };

  function base(time: number) {
    ctx.fillStyle = "#050608";
    ctx.fillRect(0, 0, w, h);
    // manzanas
    for (const bl of blocks) {
      ctx.fillStyle = rgba(cMid, bl.a);
      ctx.fillRect(bl.x + 5, bl.y + 5, cell - 10, cell - 10);
    }
    // calles
    ctx.strokeStyle = rgba(cMid, 0.06);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < cols; i++) {
      const p = P(i, 0);
      ctx.moveTo(p.x, 0);
      ctx.lineTo(p.x, h);
    }
    for (let j = 0; j < rows; j++) {
      const p = P(0, j);
      ctx.moveTo(0, p.y);
      ctx.lineTo(w, p.y);
    }
    ctx.stroke();
    // río (tapa la grilla) con ondas
    ctx.fillStyle = "#06121a";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, riverY(x));
    ctx.lineTo(w, 0);
    ctx.closePath();
    ctx.fill();
    for (let k = 1; k <= 3; k++) {
      ctx.strokeStyle = rgba(cMid, 0.1 / k);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = riverY(x) - k * 12 + Math.sin(x / 40 + time * 0.8 + k) * 2.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function nodes(time: number) {
    ctx.globalCompositeOperation = "lighter";
    for (const [idx, n] of homes.entries()) {
      const p = P(n.i, n.j);
      const tw = 0.35 + 0.25 * Math.sin(time * 1.3 + idx * 1.7);
      ctx.fillStyle = rgba(cMid, tw);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const n of shops) {
      const p = P(n.i, n.j);
      ctx.shadowColor = rgba(cAcc, 0.9);
      ctx.shadowBlur = 14;
      ctx.fillStyle = rgba(cAcc, 0.95);
      ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
    }
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  function trips(time: number) {
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let k = 0; k < LANES; k++) {
      const T = lanePeriod[k];
      const x = time / T + laneOffset[k];
      const c = Math.floor(x);
      const ph = x - c; // 0..1 dentro del ciclo
      const t = trip(k, c);
      const travel = 0.78; // 78% viajando, el resto: llegada + pausa
      const u = Math.min(1, ph / travel);
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      // estela: últimos ~35% del recorrido hecho
      const tail = Math.max(0, ease - 0.35);
      const steps = 22;
      for (let s = 0; s < steps; s++) {
        const u0 = tail + ((ease - tail) * s) / steps;
        const u1 = tail + ((ease - tail) * (s + 1)) / steps;
        const p0 = at(t, u0);
        const p1 = at(t, u1);
        const a = ((s + 1) / steps) * (ph < travel ? 0.85 : Math.max(0, 0.85 - (ph - travel) * 6));
        ctx.strokeStyle = rgba(t.color, a);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      if (ph < travel) {
        const head = at(t, ease);
        ctx.shadowColor = rgba(t.color, 1);
        ctx.shadowBlur = 18;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(head.x, head.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        // llegada: la casa late con un anillo que se expande
        const q = (ph - travel) / (1 - travel);
        ctx.strokeStyle = rgba(t.color, 0.9 * (1 - q));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.b.x, t.b.y, 4 + q * 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = rgba(t.color, 1 - q * 0.6);
        ctx.beginPath();
        ctx.arc(t.b.x, t.b.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  return (time: number) => {
    ctx.clearRect(0, 0, w, h);
    base(time);
    trips(time);
    nodes(time);
  };
};

/* ───────────────────────────── Berisso (bandera + mapa) ─────────────────────────────
 * Para fondo CLARO (brand.theme = "light"). El escudo de la bandera de Berisso
 * cobra vida: sol con su corona de hojas girando, el río con olas, el barco rojo
 * meciéndose y la chimenea echando humo. Alrededor, los barrios aparecen como
 * pines y se conectan al escudo y entre sí con viajes en los colores de la bandera.
 * Colores fijos de la bandera (no usa la paleta del cliente).
 */
function berissoPainter({ ctx, w, h, seed }: PainterCtx) {
  const NAVY: RGB = [16, 28, 84];
  const SKY: RGB = [58, 160, 226];
  const SUN: RGB = [255, 222, 20];
  const GREEN: RGB = [47, 155, 58];
  const RED: RGB = [227, 18, 27];
  const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
  const easeOutBack = (x: number) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const rand = makeRng(Math.floor(seed * 1000) + 77);

  const wide = w >= 760;
  const cx = wide ? w * 0.74 : w * 0.5;
  const cy = h * 0.5;
  const R = wide ? Math.min(h * 0.3, w * 0.17) : Math.min(h * 0.28, w * 0.34);
  const hy = R * 0.1; // horizonte dentro del escudo

  // Barrios en coordenadas relativas al escudo (unidades de R), geografía aproximada:
  // río al NE, Ensenada al N/NO, La Plata al SO.
  type Pin = { name: string; dx: number; dy: number; c: RGB; big?: boolean };
  const PINS: Pin[] = [
    { name: "Ensenada", dx: -1.25, dy: -0.95, c: SKY, big: true },
    { name: "La Plata", dx: -1.3, dy: 0.72, c: GREEN, big: true },
    { name: "Villa Argüello", dx: -1.3, dy: -0.15, c: RED },
    { name: "Villa San Carlos", dx: -0.95, dy: 1.3, c: SKY },
    { name: "Barrio Obrero", dx: -0.2, dy: 1.42, c: GREEN },
    { name: "El Carmen", dx: 0.9, dy: 1.25, c: RED },
    { name: "Los Talas", dx: 1.5, dy: 0.55, c: GREEN },
    { name: "Isla Paulino", dx: 1.45, dy: -0.6, c: SKY },
    { name: "Villa Zula", dx: 0.95, dy: -1.22, c: RED },
  ];
  const pts = PINS.map((p) => ({ ...p, x: cx + p.dx * R, y: cy + p.dy * R }));

  // Aristas: -1 = escudo (Berisso). Todas al escudo + algunas entre barrios.
  const EDGES: [number, number][] = [
    ...pts.map((_, i) => [-1, i] as [number, number]),
    [0, 2], [2, 1], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [0, 8],
  ];
  const EDGE_C: RGB[] = [RED, SKY, GREEN, [230, 170, 0]];
  const pinAppear = (i: number) => 0.9 + i * 0.16;

  function endpoint(i: number, toward: { x: number; y: number }) {
    if (i >= 0) return pts[i];
    const a = Math.atan2(toward.y - cy, toward.x - cx);
    return { x: cx + Math.cos(a) * R * 1.06, y: cy + Math.sin(a) * R * 1.06 };
  }
  function ctrl(a: { x: number; y: number }, b: { x: number; y: number }, k: number) {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const dx = b.x - a.x, dy = b.y - a.y;
    const bend = (k % 2 ? 0.18 : -0.18);
    return { x: mx - dy * bend, y: my + dx * bend };
  }
  function qpt(a: { x: number; y: number }, c: { x: number; y: number }, b: { x: number; y: number }, u: number) {
    const v = 1 - u;
    return { x: v * v * a.x + 2 * v * u * c.x + u * u * b.x, y: v * v * a.y + 2 * v * u * c.y + u * u * b.y };
  }

  // Hojitas y papelitos flotando, en colores de la bandera.
  const FLOAT = Array.from({ length: 16 }, (_, i) => ({
    x: rand() * w,
    y: rand() * h,
    s: 4 + rand() * 6,
    sp: 6 + rand() * 14,
    rot: rand() * Math.PI * 2,
    c: [SUN, SKY, GREEN, RED][i % 4] as RGB,
    leaf: i % 2 === 0,
  }));

  function leafPath(L: number) {
    const W = L * 0.42;
    ctx.beginPath();
    ctx.moveTo(-0.45 * L, 0);
    ctx.bezierCurveTo(-0.25 * L, -W, 0.3 * L, -W * 0.8, 0.55 * L, 0);
    ctx.bezierCurveTo(0.3 * L, W * 0.8, -0.25 * L, W, -0.45 * L, 0);
    ctx.closePath();
  }

  function background(t: number) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#fbf8ef");
    g.addColorStop(1, "#eef6fb");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Río de la Plata arriba a la derecha, con olas.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    for (let x = w * 0.5; x <= w + 10; x += 10) {
      const k = (x - w * 0.5) / (w * 0.5);
      const y = h * (0.06 + k * k * 0.32) + Math.sin(x * 0.012 + t * 0.8) * 6;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, 0);
    ctx.closePath();
    const rg = ctx.createLinearGradient(w, 0, w * 0.6, h * 0.4);
    rg.addColorStop(0, rgba(SKY, 0.28));
    rg.addColorStop(1, rgba(SKY, 0.06));
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = rgba([255, 255, 255], 0.7);
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 6; r++) {
      ctx.beginPath();
      for (let x = w * 0.5; x <= w; x += 8) {
        const y = r * 26 + 14 + Math.sin(x * 0.03 + t * 1.4 + r) * 3;
        x === w * 0.5 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.setLineDash([14, 22]);
      ctx.lineDashOffset = -t * 18 - r * 9;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Trama de mapa: puntitos de manzanas.
    ctx.fillStyle = rgba(NAVY, 0.07);
    for (let y = 18; y < h; y += 28) for (let x = 18 + ((y / 28) % 2) * 14; x < w; x += 28) {
      ctx.fillRect(x, y, 2, 2);
    }

    // Papelitos flotando.
    for (const f of FLOAT) {
      const y = ((f.y - t * f.sp) % (h + 40) + h + 40) % (h + 40) - 20;
      const x = f.x + Math.sin(t * 0.6 + f.rot) * 18;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(f.rot + t * 0.5);
      ctx.fillStyle = rgba(f.c, 0.55);
      if (f.leaf) { leafPath(f.s * 2.2); ctx.fill(); } else ctx.fillRect(-f.s / 2, -f.s / 4, f.s, f.s / 2);
      ctx.restore();
    }
  }

  function edges(t: number) {
    EDGES.forEach(([a, b], k) => {
      const start = Math.max(a >= 0 ? pinAppear(a) : 0.6, pinAppear(b)) + 0.15;
      const grow = clamp01((t - start) / 0.7);
      if (grow <= 0) return;
      const pb = pts[b];
      const A = endpoint(a, pb);
      const B = a >= 0 ? pb : pb;
      const C = ctrl(A, B, k);
      // Línea punteada que se dibuja
      ctx.beginPath();
      const N = 28;
      for (let s = 0; s <= N * grow; s++) {
        const p = qpt(A, C, B, s / N);
        s === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = rgba(NAVY, a < 0 ? 0.22 : 0.14);
      ctx.lineWidth = a < 0 ? 1.6 : 1.2;
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (grow < 1) return;

      // Viaje: va y viene entre el escudo y el barrio.
      const c = EDGE_C[k % EDGE_C.length];
      const P = 2.6 + (k % 4) * 0.55;
      const raw = ((t - start + k * 0.37) / P) % 1;
      const u = k % 2 ? 1 - raw : raw;
      for (let j = 7; j >= 0; j--) {
        const uu = k % 2 ? Math.min(1, u + j * 0.018) : Math.max(0, u - j * 0.018);
        const p = qpt(A, C, B, uu);
        ctx.beginPath();
        ctx.arc(p.x, p.y, j === 0 ? 4.2 : 3.2 - j * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = rgba(c, j === 0 ? 1 : 0.35 - j * 0.04);
        ctx.fill();
      }
      const head = qpt(A, C, B, u);
      ctx.beginPath();
      ctx.arc(head.x, head.y, 4.2, 0, Math.PI * 2);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Llegada: anillo en el destino
      if (raw > 0.88) {
        const dest = k % 2 ? A : B;
        const q = (raw - 0.88) / 0.12;
        ctx.beginPath();
        ctx.arc(dest.x, dest.y, 6 + q * 16, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(c, 0.5 * (1 - q));
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
  }

  function emblem(t: number) {
    const e = easeOutBack(clamp01((t - 0.1) / 0.9));
    if (e <= 0) return;

    // Ondas que salen del escudo (la ciudad conectándose)
    for (let r = 0; r < 3; r++) {
      const q = ((t * 0.32 + r / 3) % 1);
      ctx.beginPath();
      ctx.arc(cx, cy, R * (1.05 + q * 0.75), 0, Math.PI * 2);
      ctx.strokeStyle = rgba(SKY, 0.35 * (1 - q) * clamp01(t - 1));
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e, e);

    // Sombra
    ctx.save();
    ctx.shadowColor = rgba(NAVY, 0.25);
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 14;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.restore();

    // Interior del escudo
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = rgba(SKY, 1);
    ctx.fillRect(-R, -R, 2 * R, R + hy);
    ctx.fillStyle = rgba(GREEN, 1);
    ctx.fillRect(-R, hy, 2 * R, R);

    // Corona de hojas girando
    const N = 20;
    const ringR = R * 0.74;
    for (let i = 0; i < N; i++) {
      const appear = clamp01((t - 0.45 - i * 0.035) / 0.35);
      if (appear <= 0) continue;
      const a = (i / N) * Math.PI * 2 + t * 0.1;
      ctx.save();
      ctx.translate(Math.cos(a) * ringR, hy * 0.4 + Math.sin(a) * ringR);
      ctx.rotate(a);
      const s = easeOutBack(appear) * (1 + 0.07 * Math.sin(t * 2.2 + i));
      ctx.scale(s, s);
      leafPath(R * 0.24);
      ctx.fillStyle = rgba(SUN, 1);
      ctx.fill();
      ctx.strokeStyle = "rgba(205,160,0,0.9)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-R * 0.09, 0);
      ctx.lineTo(R * 0.1, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Sol (mitad de arriba) y río (mitad de abajo)
    const sr = R * 0.56;
    ctx.beginPath();
    ctx.arc(0, hy, sr, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = rgba(SUN, 1);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.arc(0, hy, sr * (0.7 + 0.08 * Math.sin(t * 1.5)), Math.PI, 0);
    ctx.fillStyle = "rgba(255,255,200,0.18)";
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    for (let x = -sr; x <= sr; x += 3) {
      const y = hy + Math.sin(x * 0.09 + t * 2.4) * R * 0.018;
      x === -sr ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.arc(0, hy, sr, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = rgba(NAVY, 1);
    ctx.fill();
    // reflejos en el agua
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1.4;
    for (let r = 1; r <= 3; r++) {
      const yy = hy + r * R * 0.1;
      const half = Math.sqrt(Math.max(0, sr * sr - (yy - hy) ** 2)) * 0.7;
      ctx.setLineDash([R * 0.08, R * 0.1]);
      ctx.lineDashOffset = -t * 20 * (r % 2 ? 1 : -1);
      ctx.beginPath();
      ctx.moveTo(-half, yy);
      ctx.lineTo(half, yy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Chimenea (el frigorífico) y humo
    const chX = R * 0.05, chW = R * 0.11, chTop = hy - R * 0.46;
    for (let p = 0; p < 6; p++) {
      const q = ((t * 0.35 + p / 6) % 1);
      const px = chX + chW / 2 + q * R * 0.32 + Math.sin(t + p) * R * 0.02;
      const py = chTop - q * R * 0.42;
      ctx.beginPath();
      ctx.arc(px, py, R * (0.035 + q * 0.07), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - q)})`;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(chX, hy);
    ctx.lineTo(chX + R * 0.01, chTop);
    ctx.lineTo(chX + chW - R * 0.01, chTop);
    ctx.lineTo(chX + chW, hy);
    ctx.closePath();
    ctx.fillStyle = rgba(RED, 1);
    ctx.fill();
    ctx.fillStyle = "rgba(120,0,0,0.35)";
    ctx.fillRect(chX + R * 0.01, chTop + R * 0.04, chW - R * 0.02, R * 0.025);

    // Barco meciéndose
    ctx.save();
    ctx.translate(-R * 0.04, hy + R * 0.02 + Math.sin(t * 1.7) * R * 0.022);
    ctx.rotate(Math.sin(t * 1.2) * 0.05);
    ctx.fillStyle = rgba(RED, 1);
    ctx.strokeStyle = "rgba(140,0,8,0.9)";
    ctx.lineWidth = Math.max(1, R * 0.012);
    // cabina
    ctx.beginPath();
    ctx.roundRect(-R * 0.16, -R * 0.2, R * 0.2, R * 0.12, R * 0.02);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(-R * 0.12, -R * 0.17, R * 0.045, R * 0.04);
    ctx.fillRect(-R * 0.055, -R * 0.17, R * 0.045, R * 0.04);
    // casco
    ctx.beginPath();
    ctx.moveTo(-R * 0.3, -R * 0.09);
    ctx.lineTo(R * 0.3, -R * 0.13);
    ctx.lineTo(R * 0.2, R * 0.05);
    ctx.lineTo(-R * 0.22, R * 0.05);
    ctx.closePath();
    ctx.fillStyle = rgba(RED, 1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // clip

    // Aro rojo y filete blanco
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(RED, 1);
    ctx.lineWidth = R * 0.06;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.05, 0, Math.PI * 2);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = R * 0.03;
    ctx.stroke();
    // órbita punteada girando
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.14, 0, Math.PI * 2);
    ctx.setLineDash([3, 9]);
    ctx.lineDashOffset = -t * 12;
    ctx.strokeStyle = rgba(NAVY, 0.35);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();

    // Cartel BERISSO
    const lab = clamp01((t - 1.1) / 0.5);
    if (lab > 0) {
      ctx.save();
      ctx.globalAlpha = lab;
      ctx.font = `800 ${Math.round(Math.max(12, R * 0.1))}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      const txt = "BERISSO";
      const tw = ctx.measureText(txt).width + R * 0.22;
      const th = Math.max(24, R * 0.18);
      const ly = cy - R * 1.2 - th / 2 - (1 - lab) * 10;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, ly - th / 2, tw, th, th / 2);
      ctx.fillStyle = rgba(NAVY, 1);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, cx, ly + 1);
      ctx.restore();
    }
  }

  function pins(t: number) {
    ctx.font = `600 12px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textBaseline = "middle";
    pts.forEach((p, i) => {
      const a = clamp01((t - pinAppear(i)) / 0.5);
      if (a <= 0) return;
      const s = easeOutBack(a);
      const pr = p.big ? 9 : 7;
      // latido suave
      const beat = 1 + 0.12 * Math.max(0, Math.sin(t * 2 + i * 0.9)) ** 8;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s * beat, s * beat);
      ctx.beginPath();
      ctx.arc(0, 0, pr + 3, 0, Math.PI * 2);
      ctx.fillStyle = rgba(p.c, 0.18);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = rgba(p.c, 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, pr * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = rgba(NAVY, 1);
      ctx.fill();
      ctx.restore();

      // etiqueta
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `${p.big ? 700 : 600} ${p.big ? 13 : 12}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      const tw = ctx.measureText(p.name).width;
      const padX = 8, bh = 22;
      let lx = p.x + pr + 8;
      if (lx + tw + padX * 2 > w - 6) lx = p.x - pr - 8 - tw - padX * 2;
      ctx.beginPath();
      ctx.roundRect(lx, p.y - bh / 2, tw + padX * 2, bh, 11);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.shadowColor = rgba(NAVY, 0.12);
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = rgba(NAVY, 0.92);
      ctx.textAlign = "left";
      ctx.fillText(p.name, lx + padX, p.y + 1);
      ctx.restore();
    });
  }

  return (time: number) => {
    // reduced-motion pinta un solo frame con time=0: mostrar todo armado.
    const t = time === 0 ? 30 : time;
    ctx.clearRect(0, 0, w, h);
    background(t);
    edges(t);
    emblem(t);
    pins(t);
  };
}


/* ───────────────────────────── Frío (refrigeración / climatización) ─────────────────────────────
 * Pensado para fondo CLARO (brand.theme = "light") pero sirve en oscuro. Un cristal de
 * hielo hexagonal crece rama por rama (dendritas con ramificaciones a 60°) mientras
 * corre aire frío en líneas de flujo que esquivan el cristal y flota escarcha. Alrededor,
 * los rubros del negocio aparecen como pines y reciben pulsos desde el centro, como cuando
 * se actualiza el dólar y se mueven todos los precios a la vez. Usa la paleta del cliente:
 * colors[0] = primario, colors[1] = hielo/medio, colors[2] = acento (los pulsos).
 */
function frioPainter({ ctx, w, h, colors, seed }: PainterCtx) {
  const P = colors[0] ?? [22, 119, 217];
  const ICE = colors[1] ?? [143, 214, 232];
  const ACC = colors[2] ?? [226, 99, 44];
  const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
  const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
  const easeOutBack = (x: number) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const rand = makeRng(Math.floor(seed * 1000) + 826);

  const wide = w >= 760;
  const cx = wide ? w * 0.74 : w * 0.5;
  const cy = h * 0.5;
  const R = wide ? Math.min(h * 0.27, w * 0.15) : Math.min(h * 0.26, w * 0.3);

  // Ramas del cristal: un brazo principal y sub-ramas a ±60°, con 2 niveles.
  type Seg = { x1: number; y1: number; x2: number; y2: number; t0: number; t1: number; wgt: number };
  const segs: Seg[] = [];
  const GROW = 3.2; // segundos que tarda en armarse
  function branch(x: number, y: number, ang: number, len: number, depth: number, t0: number) {
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    const dur = GROW * (len / R) * 0.55;
    segs.push({ x1: x, y1: y, x2, y2, t0, t1: t0 + dur, wgt: depth === 0 ? 2.4 : depth === 1 ? 1.5 : 1 });
    if (depth >= 2) return;
    const n = depth === 0 ? 3 : 2;
    for (let k = 1; k <= n; k++) {
      const f = k / (n + 1) + (rand() - 0.5) * 0.06;
      const bx = x + Math.cos(ang) * len * f, by = y + Math.sin(ang) * len * f;
      const sub = len * (depth === 0 ? 0.42 - k * 0.06 : 0.38) * (0.9 + rand() * 0.2);
      const ts = t0 + dur * f;
      branch(bx, by, ang - Math.PI / 3, sub, depth + 1, ts);
      branch(bx, by, ang + Math.PI / 3, sub, depth + 1, ts);
    }
  }
  // Una sola semilla de ramas, replicada 6 veces por simetría (rotación).
  branch(0, 0, 0, R, 0, 0.25);

  // Rubros alrededor del cristal (unidades de R).
  type Pin = { name: string; a: number; d: number };
  const NAMES = ["Caños de cobre", "Gases", "Capacitores", "Compresores", "Herramientas", "Splits", "Cables"];
  const pins: (Pin & { x: number; y: number })[] = NAMES.map((name, i) => {
    // En pantallas anchas el texto ocupa la izquierda: los pines van en el arco derecho.
    const a = wide
      ? -Math.PI * 0.62 + (i / (NAMES.length - 1)) * Math.PI * 1.24
      : -Math.PI / 2 + (i / NAMES.length) * Math.PI * 2 + 0.22;
    const d = 1.55 + (i % 2) * 0.22;
    return { name, a, d, x: cx + Math.cos(a) * R * d, y: cy + Math.sin(a) * R * d * 0.92 };
  });
  const pinAppear = (i: number) => 2.2 + i * 0.18;

  // Líneas de flujo de aire frío (izq → der), se desvían alrededor del cristal.
  const nStream = wide ? 9 : 6;
  const streams = Array.from({ length: nStream }, (_, i) => ({
    y0: h * (0.12 + (0.76 * i) / (nStream - 1)),
    sp: 0.06 + rand() * 0.05,
    ph: rand(),
    amp: 6 + rand() * 10,
  }));
  function flowY(x: number, y0: number, t: number, amp: number) {
    const dx = x - cx, dy = y0 - cy;
    const r2 = (R * 1.25) * (R * 1.25);
    const push = (r2 / (dx * dx + dy * dy + r2)) * (dy >= 0 ? 1 : -1) * R * 0.55;
    return y0 + push + Math.sin(x * 0.012 + t * 0.8 + y0) * amp * 0.4;
  }

  // Escarcha
  const flakes = Array.from({ length: wide ? 46 : 26 }, () => ({
    x: rand() * w, y: rand() * h, r: 0.8 + rand() * 2.2, vy: 6 + rand() * 12, vx: 8 + rand() * 14, ph: rand() * 6.28,
  }));

  function background(t: number) {
    // Halo frío detrás del cristal
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.3);
    g.addColorStop(0, rgba(ICE, 0.32));
    g.addColorStop(0.5, rgba(ICE, 0.1));
    g.addColorStop(1, rgba(ICE, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Aire
    ctx.lineWidth = 1.2;
    for (const s of streams) {
      ctx.beginPath();
      for (let x = -10; x <= w + 10; x += 14) {
        const y = flowY(x, s.y0, t, s.amp);
        if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgba(P, 0.07);
      ctx.stroke();
      // ráfaga que viaja por la línea
      const hx = ((t * s.sp + s.ph) % 1) * (w + 200) - 100;
      const grad = ctx.createLinearGradient(hx - 120, 0, hx, 0);
      grad.addColorStop(0, rgba(P, 0));
      grad.addColorStop(1, rgba(P, 0.45));
      ctx.beginPath();
      for (let x = hx - 120; x <= hx; x += 8) {
        const y = flowY(x, s.y0, t, s.amp);
        if (x === hx - 120) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.lineWidth = 1.2;
    }
  }

  function crystal(t: number) {
    const spin = t * 0.04;
    const breathe = 1 + Math.sin(t * 0.9) * 0.012;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    ctx.scale(breathe, breathe);
    ctx.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 3);
      for (const s of segs) {
        const p = clamp01((t - s.t0) / (s.t1 - s.t0));
        if (p <= 0) continue;
        const x2 = s.x1 + (s.x2 - s.x1) * easeOut(p), y2 = s.y1 + (s.y2 - s.y1) * easeOut(p);
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = rgba(ICE, 0.55);
        ctx.lineWidth = s.wgt * 4.2;
        ctx.stroke();
        ctx.strokeStyle = rgba(P, 0.9);
        ctx.lineWidth = s.wgt;
        ctx.stroke();
        if (p < 1) {
          ctx.beginPath();
          ctx.arc(x2, y2, 2.2 + s.wgt, 0, Math.PI * 2);
          ctx.fillStyle = rgba([255, 255, 255], 0.95);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    // núcleo hexagonal
    const core = easeOutBack(clamp01(t / 0.6)) * R * 0.16;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const x = Math.cos(a) * core, y = Math.sin(a) * core;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = rgba([255, 255, 255], 0.92);
    ctx.fill();
    ctx.strokeStyle = rgba(P, 0.9);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // Destellos que recorren las puntas del cristal
    for (let k = 0; k < 6; k++) {
      const ph = (t * 0.35 + k / 6) % 1;
      if (t < GROW) break;
      const a = spin + (k * Math.PI) / 3;
      const d = R * breathe * ph;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      const al = Math.sin(ph * Math.PI);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
      g.addColorStop(0, rgba([255, 255, 255], 0.9 * al));
      g.addColorStop(1, rgba(ICE, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Pulso "precio actualizado": cada ~4.5 s una onda desde el núcleo llega a todos los rubros.
  const PULSE = 4.5;
  function pulses(t: number) {
    if (t < pinAppear(NAMES.length - 1) + 0.4) return;
    const local = (t - 3) % PULSE;
    const p = clamp01(local / 1.6);
    if (p > 0 && p < 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.2 + p * R * 1.7, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(ACC, 0.35 * (1 - p));
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    pins.forEach((pin, i) => {
      // trayecto curvo centro → pin con partícula de acento
      const mx = (cx + pin.x) / 2 + Math.cos(pin.a + Math.PI / 2) * R * 0.25;
      const my = (cy + pin.y) / 2 + Math.sin(pin.a + Math.PI / 2) * R * 0.25;
      const ap = clamp01((t - pinAppear(i)) / 0.6);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(mx, my, pin.x, pin.y);
      ctx.setLineDash([3, 6]);
      ctx.strokeStyle = rgba(P, 0.16 * ap);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      const q = clamp01((local - i * 0.06) / 1.4);
      if (q > 0 && q < 1) {
        const u = easeOut(q);
        const x = (1 - u) * (1 - u) * cx + 2 * (1 - u) * u * mx + u * u * pin.x;
        const y = (1 - u) * (1 - u) * cy + 2 * (1 - u) * u * my + u * u * pin.y;
        ctx.save();
        ctx.shadowColor = rgba(ACC, 0.8);
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = rgba(ACC, 0.95);
        ctx.fill();
        ctx.restore();
      }
    });
  }

  function drawPins(t: number) {
    const fs = wide ? 12 : 10.5;
    ctx.font = `600 ${fs}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = "middle";
    const local = (t - 3) % PULSE;
    pins.forEach((pin, i) => {
      const ap = easeOutBack(clamp01((t - pinAppear(i)) / 0.5));
      if (ap <= 0) return;
      // flash cuando llega el pulso
      const hit = clamp01(1 - Math.abs(local - (1.4 + i * 0.06)) / 0.35);
      const tw = ctx.measureText(pin.name).width;
      const padX = 10, ph = fs + 12;
      const bw = tw + padX * 2 + 14;
      const left = pin.x < cx;
      const bx = Math.max(8, Math.min(w - bw - 8, left ? pin.x - bw + 8 : pin.x - 8));
      const by = pin.y - ph / 2;
      ctx.save();
      ctx.globalAlpha = clamp01(ap) * (w < 1100 ? 0.32 : 1);
      ctx.translate(pin.x, pin.y);
      ctx.scale(ap, ap);
      ctx.translate(-pin.x, -pin.y);
      ctx.shadowColor = rgba(P, 0.18 + hit * 0.25);
      ctx.shadowBlur = 14 + hit * 10;
      ctx.shadowOffsetY = 4;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, ph, ph / 2);
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = rgba(hit > 0.05 ? ACC : P, 0.18 + hit * 0.6);
      ctx.lineWidth = 1;
      ctx.stroke();
      // punto de estado
      const dx = bx + padX + 3;
      ctx.beginPath();
      ctx.arc(dx, pin.y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = rgba(hit > 0.05 ? ACC : [34, 160, 90], 0.95);
      ctx.fill();
      ctx.fillStyle = rgba([12, 30, 52], 0.88);
      ctx.fillText(pin.name, dx + 9, pin.y + 0.5);
      ctx.restore();
    });
  }

  function frost(t: number, dt: number) {
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.x += f.vx * dt;
      if (f.y > h + 5) { f.y = -5; f.x = rand() * w; }
      if (f.x > w + 5) f.x = -5;
      const tw = 0.45 + 0.4 * Math.sin(t * 2 + f.ph);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(P, 0.12 + tw * 0.12);
      ctx.fill();
    }
  }

  let lastT = 0;
  return (time: number) => {
    // reduced-motion pinta un solo frame con time=0: mostrar todo armado.
    const t = time === 0 ? 30 : time;
    const dt = time === 0 ? 0 : Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    ctx.clearRect(0, 0, w, h);
    // Por debajo de ~1100px el cristal queda detrás del texto: se baja la intensidad.
    ctx.globalAlpha = w < 1100 ? 0.32 : 1;
    background(t);
    frost(t, dt);
    pulses(t);
    crystal(t);
    drawPins(t);
  };
}


/* ─────────────────────── Planos / desarrollos y alquileres ─────────────────────── */

/**
 * Plano de fachada que se dibuja solo (como un plotter): dos edificios de 2 pisos
 * con sus unidades, cotas en m² y cocheras. Ya armado, las unidades se "cobran":
 * se encienden con el color del cliente y sube una etiqueta (alquiler cobrado,
 * expensa pagada, liquidación emitida…). Para desarrolladoras, inmobiliarias y
 * administración de consorcios (ej. lead Plan B Arquitectura).
 */
function planosPainter({ ctx, w, h, colors, seed }: PainterCtx) {
  const P = colors[0] ?? [168, 144, 46];
  const MID = colors[1] ?? [217, 191, 90];
  const ACC = colors[2] ?? [185, 87, 47];
  const INK: RGB = [61, 58, 54];
  const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
  const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
  const rand = makeRng(Math.floor(seed * 1000) + 456);

  const wide = w >= 760;
  const x0 = wide ? w * 0.62 : w * 0.06;
  const x1 = wide ? w * 0.975 : w * 0.94;
  const span = x1 - x0;
  const gap = span * 0.06;
  const bw = (span - gap) / 2;
  const fh = Math.min(h * 0.14, bw * 0.34); // alto de piso
  const ground = h * (wide ? 0.68 : 0.7);

  type Seg = { ax: number; ay: number; bx: number; by: number; t0: number; t1: number; wgt: number; c: RGB; a: number };
  const segs: Seg[] = [];
  const line = (ax: number, ay: number, bx: number, by: number, t0: number, dur: number, wgt = 1.4, c: RGB = INK, a = 0.75) =>
    segs.push({ ax, ay, bx, by, t0, t1: t0 + dur, wgt, c, a });

  type Unit = { x: number; y: number; w: number; h: number; label: string; t: number; hit: number; tag: string; tagT: number };
  const units: Unit[] = [];
  const TAGS = ["Alquiler cobrado · US$ 450", "Expensa pagada", "Recibo enviado por WhatsApp", "Aumento aplicado · 4%", "Al día", "Alquiler cobrado · US$ 420"];

  ["A", "B"].forEach((ed, bi) => {
    const bx = x0 + bi * (bw + gap);
    const top = ground - fh * 2 - fh * 0.35;
    const tb = 0.25 + bi * 0.45;
    // contorno
    line(bx, ground, bx, top, tb, 0.5, 2.2);
    line(bx, top, bx + bw, top, tb + 0.5, 0.7, 2.2);
    line(bx + bw, top, bx + bw, ground, tb + 1.2, 0.5, 2.2);
    // losa intermedia y parapeto
    line(bx, ground - fh, bx + bw, ground - fh, tb + 1.4, 0.6, 1.2, INK, 0.5);
    line(bx, top + fh * 0.35, bx + bw, top + fh * 0.35, tb + 1.5, 0.6, 1, INK, 0.35);
    // divisiones y unidades
    const uw = bw / 4;
    for (let k = 1; k < 4; k++) {
      line(bx + uw * k, ground, bx + uw * k, top + fh * 0.35, tb + 1.7 + k * 0.08, 0.45, 0.9, INK, 0.3);
    }
    for (let f = 0; f < 2; f++) {
      for (let k = 0; k < 4; k++) {
        const n = f === 0 ? k + 1 : k + 5;
        units.push({
          x: bx + uw * k,
          y: ground - fh * (f + 1),
          w: uw,
          h: fh,
          label: `${n} ${ed}`,
          t: tb + 2 + (f * 4 + k) * 0.05,
          hit: 0,
          tag: TAGS[Math.floor(rand() * TAGS.length)],
          tagT: -10,
        });
      }
    }
  });
  // terreno
  line(x0 - span * 0.04, ground, x1 + span * 0.02, ground, 0.1, 1.3, 1.6, INK, 0.55);
  const total = 3.4;

  // cocheras (rectángulos punteados debajo)
  const cochY = ground + fh * 0.45;
  const cochH = fh * 0.38;

  // pulsos
  let nextHit = total + 0.4;
  const order = units.map((_, i) => i).sort(() => rand() - 0.5);
  let oi = 0;

  function drawSeg(sg: Seg, t: number) {
    const k = ease((t - sg.t0) / (sg.t1 - sg.t0));
    if (k <= 0) return;
    const ex = sg.ax + (sg.bx - sg.ax) * k;
    const ey = sg.ay + (sg.by - sg.ay) * k;
    ctx.beginPath();
    ctx.moveTo(sg.ax, sg.ay);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = rgba(sg.c, sg.a);
    ctx.lineWidth = sg.wgt;
    ctx.lineCap = "square";
    ctx.stroke();
    if (k < 1) {
      // punta del plotter
      ctx.beginPath();
      ctx.arc(ex, ey, 3, 0, Math.PI * 2);
      ctx.fillStyle = rgba(P, 0.95);
      ctx.shadowColor = rgba(P, 0.8);
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
    }
  }

  function grid() {
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(INK, 0.04);
    const g = 26;
    ctx.beginPath();
    for (let x = (x0 % g) - g; x < w; x += g) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y < h; y += g) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  function roofMark(t: number) {
    // el trazo diagonal del logo, grande y suave, detrás del dibujo
    const k = ease((t - 0.05) / 1.6);
    if (k <= 0) return;
    const ax = x0, ay = ground - fh * 3.6;
    const bx = x0 + span * 0.62, by = ground - fh * 2.45;
    ctx.beginPath();
    ctx.moveTo(ax, ground);
    ctx.lineTo(ax, ay + (ground - ay) * (1 - Math.min(1, k * 2)));
    ctx.strokeStyle = rgba(INK, 0.1);
    ctx.lineWidth = 6;
    ctx.stroke();
    if (k > 0.5) {
      const k2 = (k - 0.5) * 2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + (bx - ax) * k2, ay + (by - ay) * k2);
      ctx.strokeStyle = rgba(INK, 0.1);
      ctx.stroke();
    }
  }

  function dims(t: number) {
    const a = clamp01((t - 2.6) / 0.8);
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.strokeStyle = rgba(INK, 0.35);
    ctx.fillStyle = rgba(INK, 0.55);
    ctx.lineWidth = 1;
    ctx.font = `500 ${Math.max(9, Math.min(11, fh * 0.16))}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    // cota horizontal sobre el edificio A
    const yTop = ground - fh * 2 - fh * 0.35 - fh * 0.3;
    const bx = x0;
    ctx.beginPath();
    ctx.moveTo(bx, yTop);
    ctx.lineTo(bx + bw, yTop);
    ctx.moveTo(bx, yTop - 4);
    ctx.lineTo(bx, yTop + 4);
    ctx.moveTo(bx + bw, yTop - 4);
    ctx.lineTo(bx + bw, yTop + 4);
    ctx.stroke();
    ctx.fillText("Edificio A · Los Robles 456", bx + bw / 2, yTop - 6);
    const bx2 = x0 + bw + gap;
    ctx.beginPath();
    ctx.moveTo(bx2, yTop);
    ctx.lineTo(bx2 + bw, yTop);
    ctx.moveTo(bx2, yTop - 4);
    ctx.lineTo(bx2, yTop + 4);
    ctx.moveTo(bx2 + bw, yTop - 4);
    ctx.lineTo(bx2 + bw, yTop + 4);
    ctx.stroke();
    ctx.fillText("Edificio B · Los Robles 466", bx2 + bw / 2, yTop - 6);
    ctx.restore();
  }

  function drawUnits(t: number, dt: number) {
    const fs = Math.max(9, Math.min(12, fh * 0.2));
    for (const u of units) {
      const a = clamp01((t - u.t) / 0.4);
      if (a <= 0) continue;
      u.hit = Math.max(0, u.hit - dt * 0.55);
      // relleno base + destello cuando "se cobra"
      ctx.fillStyle = rgba(P, 0.06 * a + u.hit * 0.45);
      ctx.fillRect(u.x + 2, u.y + 2, u.w - 4, u.h - 4);
      if (u.hit > 0.02) {
        ctx.strokeStyle = rgba(P, u.hit);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(u.x + 2, u.y + 2, u.w - 4, u.h - 4);
      }
      // ventana
      const ww = u.w * 0.34, wh = u.h * 0.38;
      const wx = u.x + u.w * 0.5 - ww / 2, wy = u.y + u.h * 0.36;
      ctx.strokeStyle = rgba(INK, 0.4 * a);
      ctx.lineWidth = 1;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.stroke();
      ctx.fillStyle = rgba(INK, 0.55 * a);
      ctx.font = `600 ${fs}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = "left";
      ctx.fillText(u.label, u.x + 6, u.y + fs + 3);
    }
    // cocheras
    const ca = clamp01((t - 2.9) / 0.6);
    if (ca > 0) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rgba(INK, 0.28 * ca);
      ctx.lineWidth = 1;
      [0, 1].forEach((bi) => {
        const bx = x0 + bi * (bw + gap);
        const cw = bw / 9;
        for (let k = 0; k < 9; k++) ctx.strokeRect(bx + cw * k + 1.5, cochY, cw - 3, cochH);
      });
      ctx.restore();
    }
  }

  function tags(t: number) {
    const fs = Math.max(10, Math.min(12.5, w * 0.009));
    ctx.font = `600 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    for (const u of units) {
      const age = t - u.tagT;
      if (age < 0 || age > 2.6) continue;
      const a = age < 0.25 ? age / 0.25 : age > 2 ? 1 - (age - 2) / 0.6 : 1;
      const y = u.y - 10 - ease(age / 0.6) * 18;
      const txt = u.tag;
      const tw = ctx.measureText(txt).width;
      const padX = 9, bh = fs + 12;
      let bx = u.x + u.w / 2 - (tw + padX * 2 + 10) / 2;
      bx = Math.max(x0, Math.min(bx, w - tw - padX * 2 - 16));
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.shadowColor = "rgba(31,29,26,0.18)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      ctx.beginPath();
      ctx.roundRect(bx, y - bh / 2, tw + padX * 2 + 10, bh, bh / 2);
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = rgba(P, 0.45);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx + padX + 3, y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = rgba(txt.startsWith("Aumento") ? ACC : txt.startsWith("Al día") ? [47, 138, 95] : P, 0.95);
      ctx.fill();
      ctx.fillStyle = "rgba(31,29,26,0.88)";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(txt, bx + padX + 12, y + 0.5);
      ctx.textBaseline = "alphabetic";
      ctx.restore();
    }
  }

  function scan(t: number) {
    if (t < total) return;
    const k = ((t - total) * 0.12) % 1;
    const x = x0 + span * k;
    const g = ctx.createLinearGradient(x - 60, 0, x, 0);
    g.addColorStop(0, rgba(MID, 0));
    g.addColorStop(1, rgba(MID, 0.16));
    ctx.fillStyle = g;
    ctx.fillRect(x - 60, ground - fh * 2.4, 60, fh * 2.4);
  }

  let lastT = 0;
  return (time: number) => {
    const t = time === 0 ? 30 : time;
    const dt = time === 0 ? 0 : Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    if (time !== 0 && t >= nextHit) {
      const u = units[order[oi % order.length]];
      oi++;
      u.hit = 1;
      u.tagT = t;
      u.tag = TAGS[Math.floor(rand() * TAGS.length)];
      nextHit = t + 0.85 + rand() * 0.5;
    }
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = w < 1100 ? 0.3 : 1;
    grid();
    roofMark(t);
    scan(t);
    drawUnits(t, dt);
    for (const sg of segs) drawSeg(sg, t);
    dims(t);
    tags(t);
  };
}

/* ───────────────────────────── Registro ───────────────────────────── */

const PAINTERS: Record<HeroVariant, HeroPainter> = {
  ecg: ecgPainter,
  chess: chessPainter,
  red: redPainter,
  calculo: calculoPainter,
  barrio: barrioPainter,
  berisso: berissoPainter,
  frio: frioPainter,
  planos: planosPainter,
};

export function HeroVisual({
  seed = 0,
  palette,
  variant = "ecg",
  className,
}: {
  seed?: number;
  palette?: RGB[];
  variant?: HeroVariant;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const context = el.getContext("2d", { alpha: true });
    if (!context) return;
    const canvas: HTMLCanvasElement = el;
    const ctx: CanvasRenderingContext2D = context;

    const colors = palette && palette.length >= 2 ? palette : RUN_PALETTE;
    const painter = PAINTERS[variant] ?? PAINTERS.ecg;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    let draw: (time: number) => void = () => {};

    function build() {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * DPR);
      canvas.height = Math.floor(h * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      draw = painter({ ctx, w, h, colors, seed });
    }

    // Cap de FPS: estos efectos ambientales no necesitan 60fps. A ~30fps el costo
    // (shadowBlur, composite "lighter") baja a la mitad sin diferencia perceptible,
    // y deja CPU/GPU libre para que el scroll de la propuesta no se trabe.
    const FRAME_MS = 1000 / 30;

    let raf = 0;
    let visibleTab = typeof document !== "undefined" ? !document.hidden : true;
    let onScreen = true; // lo setea el IntersectionObserver; empieza asumiendo visible
    let last = 0; // ts del último frame
    let elapsed = 0; // tiempo de animación acumulado (s), continuo entre pausas
    let acc = 0; // ms desde el último draw (para el throttle)

    const active = () => visibleTab && onScreen && !reduce;

    function loop(ts: number) {
      raf = requestAnimationFrame(loop);
      if (last === 0) last = ts;
      const dt = ts - last;
      last = ts;
      elapsed += dt / 1000;
      acc += dt;
      if (acc < FRAME_MS) return; // throttle a ~30fps
      acc = 0;
      draw(elapsed);
    }

    function startLoop() {
      if (raf || !active()) return;
      last = 0;
      raf = requestAnimationFrame(loop);
    }
    function stopLoop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    function sync() {
      if (active()) startLoop();
      else stopLoop();
    }

    function onVisibility() {
      visibleTab = !document.hidden;
      sync();
    }

    build();
    if (reduce) {
      draw(0);
    } else {
      startLoop();
    }

    const ro = new ResizeObserver(() => {
      build();
      if (reduce) draw(0);
    });
    ro.observe(canvas);

    // Pausa el canvas cuando el hero sale del viewport: al scrollear la propuesta
    // hacia abajo, el efecto deja de pintar y el resto de la página va fluido.
    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries[0]?.isIntersecting ?? true;
        if (!reduce) sync();
      },
      { rootMargin: "120px" },
    );
    io.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [seed, palette, variant]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
