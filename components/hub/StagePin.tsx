/**
 * Marcador de hito numerado: el detalle propio del Hub. Se usa en la hoja de ruta, el cronograma y el menú.
 * done = etapa cumplida, now = etapa actual (único uso del acento), next = por venir.
 */
export function StagePin({ n, state, size = 24 }: { n: number | null; state: "done" | "now" | "next"; size?: number }) {
  const cls =
    state === "now"
      ? "bg-accent text-ink ring-4 ring-accent-soft"
      : state === "done"
        ? "bg-fg/85 text-ink"
        : "border border-line-strong bg-ink text-faint";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-[11px] font-medium tabular-nums ${cls}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {n ?? ""}
    </span>
  );
}
