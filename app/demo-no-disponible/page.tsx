import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Demostración no disponible · RUN",
  robots: { index: false, follow: false },
};

/**
 * Pantalla que se muestra cuando una demo (/projects/<slug>) está APAGADA desde la
 * ficha del lead. El middleware reescribe acá en vez de proxear la zona.
 */
export default function DemoNoDisponible() {
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        background:
          "radial-gradient(1100px 520px at 50% -10%, #15202b 0%, transparent 55%), #0a0f14",
        color: "#e8eef2",
        fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
        padding: "2rem 1.25rem",
      }}
    >
      <div style={{ maxWidth: 520, textAlign: "center" }}>
        <p
          style={{
            textTransform: "uppercase",
            letterSpacing: "0.18em",
            fontSize: "0.72rem",
            color: "#5fd0bb",
            fontWeight: 700,
          }}
        >
          RUN · Demostración
        </p>
        <h1 style={{ fontSize: "clamp(1.6rem, 4vw, 2.3rem)", margin: "0.7rem 0 0.9rem", letterSpacing: "-0.02em" }}>
          Esta demostración no está disponible
        </h1>
        <p style={{ color: "#9fb2bc", lineHeight: 1.6, margin: "0 auto 1.6rem", maxWidth: 440 }}>
          El entorno de demostración está pausado por el momento. Si querés retomarlo o
          ver el proyecto en vivo, escribinos y lo reactivamos enseguida.
        </p>
        <a
          href="https://wa.me/5491166006717"
          style={{
            display: "inline-block",
            textDecoration: "none",
            background: "linear-gradient(100deg,#5fe3c6,#2bbfa3)",
            color: "#06211c",
            fontWeight: 700,
            fontSize: "0.92rem",
            borderRadius: 999,
            padding: "0.7rem 1.4rem",
          }}
        >
          Hablar con RUN
        </a>
        <p style={{ marginTop: "1.6rem" }}>
          <a href="https://run72.app" style={{ color: "#7fa3ad", fontSize: "0.85rem", textDecoration: "none" }}>
            ← Volver a run72.app
          </a>
        </p>
      </div>
    </main>
  );
}
