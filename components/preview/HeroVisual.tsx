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
export type HeroVariant = "ecg" | "chess";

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

/* ───────────────────────────── Registro ───────────────────────────── */

const PAINTERS: Record<HeroVariant, HeroPainter> = {
  ecg: ecgPainter,
  chess: chessPainter,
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

    let raf = 0;
    let running = true;
    let start = 0;
    function loop(ts: number) {
      if (!running) return;
      if (!start) start = ts;
      draw((ts - start) / 1000);
      raf = requestAnimationFrame(loop);
    }

    function onVisibility() {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!reduce) {
        running = true;
        start = 0;
        raf = requestAnimationFrame(loop);
      }
    }

    build();
    if (reduce) {
      draw(0);
    } else {
      raf = requestAnimationFrame(loop);
    }

    const ro = new ResizeObserver(() => {
      build();
      if (reduce) draw(0);
    });
    ro.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [seed, palette, variant]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
