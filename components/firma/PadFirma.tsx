"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

export type PadHandle = { png: () => string | null };

/** Recuadro para dibujar la firma con el dedo, el mouse o el lápiz. */
export const PadFirma = forwardRef<PadHandle>(function PadFirma(_props, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [hay, setHay] = useState(false);

  useEffect(() => {
    const c = canvas.current!;
    // Tamaño fijo del dibujo: girar el celular lo escala, no lo borra.
    const x = c.getContext("2d")!;
    x.lineWidth = 3.5;
    x.lineCap = x.lineJoin = "round";
    x.strokeStyle = "#111";
  }, []);
  useImperativeHandle(ref, () => ({ png: () => (hay ? canvas.current!.toDataURL("image/png") : null) }), [hay]);

  const punto = (e: React.PointerEvent) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  function trazo(e: React.PointerEvent) {
    if (!ultimo.current) return;
    const p = punto(e);
    const x = canvas.current!.getContext("2d")!;
    x.beginPath();
    x.moveTo(ultimo.current.x, ultimo.current.y);
    x.lineTo(p.x + 0.01, p.y);
    x.stroke();
    ultimo.current = p;
  }

  return (
    <div className="relative">
      <canvas
        ref={canvas} width={900} height={300} role="img" aria-label={hay ? "Firma dibujada" : "Recuadro para dibujar la firma"}
        className="block aspect-[3/1] w-full touch-none rounded-lg border border-neutral-300 bg-white"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); ultimo.current = punto(e); trazo(e); setHay(true); }}
        onPointerMove={trazo}
        onPointerUp={() => { ultimo.current = null; }}
        onPointerCancel={() => { ultimo.current = null; }}
      />
      {hay ? (
        <button type="button" className="absolute right-2 top-2 rounded-md bg-white px-2 py-1 text-sm underline underline-offset-4" onClick={() => { const c = canvas.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setHay(false); }}>Borrar</button>
      ) : (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-neutral-400">Dibujala acá</span>
      )}
    </div>
  );
});
