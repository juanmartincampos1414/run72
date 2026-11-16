import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tu demo está en pausa · RUN",
  robots: { index: false, follow: false },
};

/**
 * Pantalla que ve el cliente cuando su demo (/projects/<slug>) está APAGADA desde la
 * ficha del lead. Tono divertido pero comercial: la demo se reactiva cuando avanza
 * con la propuesta. El middleware reescribe acá en vez de proxear la zona.
 */
export default function DemoEnPausa() {
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        background:
          "radial-gradient(1100px 540px at 50% -8%, #16222e 0%, transparent 55%), #080d12",
        color: "#e8eef2",
        fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
        // Pad inferior extra para que el CTA no quede tapado por el banner de cookies
        // global en la primera carga (el cliente aún no dio consentimiento).
        padding: "2rem 1.25rem clamp(11rem, 24vh, 14rem)",
        overflow: "hidden",
      }}
    >
      <style>{`
        @keyframes flicker {
          0%, 100% { opacity: 1; }
          92% { opacity: 1; }
          93% { opacity: 0.35; }
          94% { opacity: 1; }
          96% { opacity: 0.6; }
          97% { opacity: 1; }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
      `}</style>

      <div style={{ maxWidth: 560, textAlign: "center", position: "relative" }}>
        <div
          style={{
            fontSize: "3.6rem",
            lineHeight: 1,
            marginBottom: "0.4rem",
            animation: "float 4s ease-in-out infinite",
          }}
        >
          🔌
        </div>

        <p
          style={{
            textTransform: "uppercase",
            letterSpacing: "0.2em",
            fontSize: "0.72rem",
            color: "#5fd0bb",
            fontWeight: 700,
            animation: "flicker 5s linear infinite",
          }}
        >
          RUN · Demo en pausa
        </p>

        <h1 style={{ fontSize: "clamp(1.7rem, 4.4vw, 2.6rem)", margin: "0.7rem 0 0.9rem", letterSpacing: "-0.02em" }}>
          Apagamos las luces de tu demo 😴
        </h1>

        <p style={{ color: "#aebcc6", lineHeight: 1.65, margin: "0 auto 0.9rem", maxWidth: 480, fontSize: "1.02rem" }}>
          Esta plataforma la construimos <strong style={{ color: "#e8eef2" }}>a tu medida</strong> para
          que la probaras de verdad. Por ahora la dejamos descansando… porque todavía no
          dimos el próximo paso juntos.
        </p>

        <p style={{ color: "#8ea0ab", lineHeight: 1.6, margin: "0 auto 1.8rem", maxWidth: 460, fontSize: "0.96rem" }}>
          La buena noticia: se vuelve a encender <strong style={{ color: "#5fe3c6" }}>al instante</strong> en
          cuanto avancemos con la propuesta. Está todo listo del otro lado, esperándote. 😉
        </p>

        <a
          href="https://wa.me/5491166006717?text=Hola%20RUN%2C%20quiero%20reactivar%20mi%20demo%20y%20avanzar%20con%20la%20propuesta"
          style={{
            display: "inline-block",
            textDecoration: "none",
            background: "linear-gradient(100deg,#5fe3c6,#2bbfa3)",
            color: "#06211c",
            fontWeight: 800,
            fontSize: "0.98rem",
            borderRadius: 999,
            padding: "0.8rem 1.7rem",
            boxShadow: "0 10px 30px -10px rgba(95,227,198,0.5)",
          }}
        >
          Quiero reactivarla → avancemos
        </a>

        <p style={{ marginTop: "1.5rem", color: "#5f7580", fontSize: "0.82rem" }}>
          Prometemos tenerla encendida antes de que termines de escribir el mensaje. 🚀
        </p>

        <p style={{ marginTop: "1.1rem" }}>
          <a href="https://run72.app" style={{ color: "#6f8a95", fontSize: "0.82rem", textDecoration: "none" }}>
            ← Volver a run72.app
          </a>
        </p>
      </div>
    </main>
  );
}
