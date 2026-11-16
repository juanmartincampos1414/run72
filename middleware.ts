import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Allowlist de admins (ver lib/admin/auth). Inline para no arrastrar deps de server al edge. */
function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const raw = process.env.ADMIN_EMAILS;
  const list = raw
    ? raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)
    : ["hola@run72.app"];
  return list.includes(email.toLowerCase());
}

// ── Gate de demos (/projects/<slug>, patrón Multi-Zone) ──────────────────────────
// Lee `lead_demos.enabled` por slug: si la demo está APAGADA desde la ficha del lead,
// en vez de proxear la zona reescribe a /demo-no-disponible. Solo chequea en
// navegaciones de documento (~1 lectura por visita), cachea unos segundos por isolate,
// y es fail-open (ante error o demo no registrada, deja pasar: no rompe la demo).
const SUPA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPA_SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DEMO_TTL_MS = 20_000;
const demoCache = new Map<string, { enabled: boolean; at: number }>();

async function demoHabilitada(slug: string): Promise<boolean> {
  const hit = demoCache.get(slug);
  if (hit && Date.now() - hit.at < DEMO_TTL_MS) return hit.enabled;
  if (!SUPA_URL || !SUPA_SERVICE) return true; // sin DB: no gatear
  try {
    const r = await fetch(
      `${SUPA_URL}/rest/v1/lead_demos?slug=eq.${encodeURIComponent(slug)}&select=enabled&limit=1`,
      { headers: { apikey: SUPA_SERVICE, authorization: `Bearer ${SUPA_SERVICE}` }, cache: "no-store" },
    );
    if (!r.ok) return true; // fail-open
    const rows = (await r.json()) as { enabled?: boolean }[];
    const enabled = rows.length === 0 ? true : rows[0].enabled !== false;
    demoCache.set(slug, { enabled, at: Date.now() });
    return enabled;
  } catch {
    return true; // fail-open
  }
}

async function gateDemo(req: NextRequest): Promise<NextResponse | null> {
  const m = req.nextUrl.pathname.match(/^\/projects\/([^/]+)(?:\/.*)?$/);
  if (!m) return null;
  // Solo gatear la navegación principal; dejar pasar assets, data y prefetch.
  if (req.headers.get("sec-fetch-dest") !== "document") return NextResponse.next();
  if (await demoHabilitada(m[1])) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/demo-no-disponible";
  url.search = `?slug=${encodeURIComponent(m[1])}`;
  return NextResponse.rewrite(url);
}

/**
 * Middleware de Run72:
 *  - /projects/<slug>  → gate de la demo (visible/apagada), sin sesión.
 *  - /hub/*            → requiere usuario autenticado (clientes).
 *  - /admin/*          → requiere admin de la allowlist.
 * Refresca la sesión de Supabase en las rutas protegidas.
 */
export async function middleware(req: NextRequest) {
  // Demos: no necesitan sesión; se resuelven antes de tocar Supabase.
  const demo = await gateDemo(req);
  if (demo) return demo;

  let res = NextResponse.next({ request: req });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return res;

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) =>
          res.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = req.nextUrl.pathname;

  // --- Business Hub (clientes): cualquier usuario autenticado ---
  if (path === "/hub" || path.startsWith("/hub/")) {
    const isHubLogin = path.startsWith("/hub/login");
    if (!user && !isHubLogin) {
      const redirect = req.nextUrl.clone();
      redirect.pathname = "/hub/login";
      return NextResponse.redirect(redirect);
    }
    if (user && isHubLogin) {
      const redirect = req.nextUrl.clone();
      redirect.pathname = "/hub";
      return NextResponse.redirect(redirect);
    }
    return res;
  }

  // --- Admin RUN72: solo allowlist ---
  const isAdmin = Boolean(user) && isAdminEmail(user?.email);
  const isLogin = path.startsWith("/admin/login");

  if (!isAdmin && !isLogin) {
    const redirect = req.nextUrl.clone();
    redirect.pathname = "/admin/login";
    return NextResponse.redirect(redirect);
  }
  if (isAdmin && isLogin) {
    const redirect = req.nextUrl.clone();
    redirect.pathname = "/admin";
    return NextResponse.redirect(redirect);
  }

  return res;
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/hub",
    "/hub/:path*",
    "/projects/:slug",
    "/projects/:slug/:path*",
  ],
};
