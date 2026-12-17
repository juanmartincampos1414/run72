"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

/** Estilos compartidos de la pantalla de cada empresa del Hub (lado RUN). */
export const campo = "h-10 w-full rounded-lg border border-line-strong bg-ink px-3 text-sm outline-none focus:border-accent";
export const btnPrincipal = "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-fg px-4 text-sm font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-40";
export const btnSec = "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line-strong px-4 text-sm transition-colors hover:bg-surface-2 disabled:opacity-40";
export const btnBorrar = "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm text-rose-300 transition-colors hover:bg-surface-2 disabled:opacity-40";

export function Campo({ label, children, ancho }: { label: string; children: React.ReactNode; ancho?: boolean }) {
  return (
    <label className={`block text-sm text-muted ${ancho ? "sm:col-span-2" : ""}`}>
      <span className="mb-1.5 block">{label}</span>
      <span className="block text-fg">{children}</span>
    </label>
  );
}

/** Ventana de edición. Se cierra con Escape o la cruz; no con un clic afuera, para no perder lo escrito. */
export function Ventana({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/80 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label={titulo} className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-line-strong bg-surface p-5 sm:rounded-2xl sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-medium">{titulo}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="-mr-2 flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
