"use client";

/** Botón para imprimir / guardar como PDF (en el diálogo de impresión). */
export function PrintButton({ label = "Descargar PDF / Imprimir" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-700"
    >
      {label}
    </button>
  );
}
