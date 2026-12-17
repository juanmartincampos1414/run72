import type { NextConfig } from "next";

// URL del deploy de cada demo (zona). Se puede sobrescribir con una env en Vercel.
const IPROT_ZONE_URL = process.env.IPROT_ZONE_URL ?? "https://iprot-demo.vercel.app";
// ScanACAD (Python/FastAPI) no corre en Vercel: se despliega aparte con su Dockerfile
// (SCANACAD_BASE_PATH=/projects/scanacad). Sin esta env, no hay rewrite y la tarjeta no enlaza.
const SCANACAD_ZONE_URL = process.env.SCANACAD_ZONE_URL?.replace(/\/$/, "");
// GRWM Private — app Next aparte (basePath /projects/grwm) con base Turso.
const GRWM_ZONE_URL = process.env.GRWM_ZONE_URL ?? "https://grwm-private.vercel.app";
// Almacén en Red (lead Jose Luis) — ecommerce + MLM 6 niveles, app Next aparte (basePath /projects/almacen) con base Turso.
const ALMACEN_ZONE_URL = process.env.ALMACEN_ZONE_URL ?? "https://almacen-demo-puce.vercel.app";
// HQ Universitario (lead Carlos Rodríguez) — app de clases por materia + apuntes + freemium, app Next aparte (basePath /projects/hq) con base Turso.
const HQ_ZONE_URL = process.env.HQ_ZONE_URL ?? "https://hq-demo-one.vercel.app";
// CERCA (lead Juan Pablo Lanfredi) — marketplace de proximidad Berisso, app Next aparte (basePath /projects/cerca) con base Turso.
const CERCA_ZONE_URL = process.env.CERCA_ZONE_URL ?? "https://cerca-demo-nine.vercel.app";
// Refrigeración Pacheco (lead Mónica) — sistema de gestión + web nueva, app Next aparte (basePath /projects/pacheco), estado en el navegador.
const PACHECO_ZONE_URL = process.env.PACHECO_ZONE_URL ?? "https://pacheco-demo-two.vercel.app";
// Plan B Arquitectura (lead Omar Manso) — alquileres + consorcio Las Marías, app Next aparte (basePath /projects/planb), estado en el navegador.
const PLANB_ZONE_URL = process.env.PLANB_ZONE_URL ?? "https://planb-demo-wheat.vercel.app";
// Bariloche (propuesta privada de Juan, búsqueda de socio) — sitio estático aparte (prefijo /projects/bariloche). Sin tarjeta en el hub.
const BARILOCHE_ZONE_URL = process.env.BARILOCHE_ZONE_URL ?? "https://bariloche-demo.vercel.app";
// Amelia (presentación privada para socio inversor de un restaurante en Playa Bonita) — sitio estático aparte (prefijo /projects/amelia). Sin tarjeta en el hub.
const AMELIA_ZONE_URL = process.env.AMELIA_ZONE_URL ?? "https://amelia-demo.vercel.app";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  async redirects() {
    return [{ source: "/radar", destination: "/runit-scan", permanent: true }];
  },
  async rewrites() {
    return [
      // IPROT — la zona sirve con basePath /projects/iprot, así que se preserva el prefijo.
      { source: "/projects/iprot", destination: `${IPROT_ZONE_URL}/projects/iprot` },
      { source: "/projects/iprot/:path*", destination: `${IPROT_ZONE_URL}/projects/iprot/:path*` },
      // GRWM Private — la zona sirve con basePath /projects/grwm.
      { source: "/projects/grwm", destination: `${GRWM_ZONE_URL}/projects/grwm` },
      { source: "/projects/grwm/:path*", destination: `${GRWM_ZONE_URL}/projects/grwm/:path*` },
      // Almacén en Red — la zona sirve con basePath /projects/almacen.
      { source: "/projects/almacen", destination: `${ALMACEN_ZONE_URL}/projects/almacen` },
      { source: "/projects/almacen/:path*", destination: `${ALMACEN_ZONE_URL}/projects/almacen/:path*` },
      // HQ Universitario — la zona sirve con basePath /projects/hq.
      { source: "/projects/hq", destination: `${HQ_ZONE_URL}/projects/hq` },
      { source: "/projects/hq/:path*", destination: `${HQ_ZONE_URL}/projects/hq/:path*` },
      // CERCA — la zona sirve con basePath /projects/cerca.
      { source: "/projects/cerca", destination: `${CERCA_ZONE_URL}/projects/cerca` },
      { source: "/projects/cerca/:path*", destination: `${CERCA_ZONE_URL}/projects/cerca/:path*` },
      // Refrigeración Pacheco — la zona sirve con basePath /projects/pacheco.
      { source: "/projects/pacheco", destination: `${PACHECO_ZONE_URL}/projects/pacheco` },
      { source: "/projects/pacheco/:path*", destination: `${PACHECO_ZONE_URL}/projects/pacheco/:path*` },
      // Plan B — la zona sirve con basePath /projects/planb.
      { source: "/projects/planb", destination: `${PLANB_ZONE_URL}/projects/planb` },
      { source: "/projects/planb/:path*", destination: `${PLANB_ZONE_URL}/projects/planb/:path*` },
      // Bariloche — la zona sirve con prefijo /projects/bariloche (sin tarjeta en el hub: link privado).
      { source: "/projects/bariloche", destination: `${BARILOCHE_ZONE_URL}/projects/bariloche` },
      { source: "/projects/bariloche/:path*", destination: `${BARILOCHE_ZONE_URL}/projects/bariloche/:path*` },
      // Amelia — la zona sirve con prefijo /projects/amelia (sin tarjeta en el hub: link privado).
      { source: "/projects/amelia", destination: `${AMELIA_ZONE_URL}/projects/amelia` },
      { source: "/projects/amelia/:path*", destination: `${AMELIA_ZONE_URL}/projects/amelia/:path*` },
      // Amelia Group — prototipo de presentación institucional, en la misma zona (prefijo /projects/amelia-group). Sin tarjeta en el hub.
      { source: "/projects/amelia-group", destination: `${AMELIA_ZONE_URL}/projects/amelia-group` },
      { source: "/projects/amelia-group/:path*", destination: `${AMELIA_ZONE_URL}/projects/amelia-group/:path*` },
      // ScanACAD — la zona sirve con prefijo /projects/scanacad.
      ...(SCANACAD_ZONE_URL
        ? [
            { source: "/projects/scanacad", destination: `${SCANACAD_ZONE_URL}/projects/scanacad` },
            { source: "/projects/scanacad/:path*", destination: `${SCANACAD_ZONE_URL}/projects/scanacad/:path*` },
          ]
        : []),
      // Para sumar otro proyecto: repetir con su slug y su *_ZONE_URL, y sumar una tarjeta en app/projects/page.tsx.
    ];
  },
};

export default nextConfig;
