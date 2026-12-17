"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, FileText, Handshake, KeyRound, LayoutGrid, Lock, LogOut, Map as MapIcon, Mail, type LucideIcon } from "lucide-react";
import { Logo } from "../Logo";
import { StagePin } from "./StagePin";
import { ETAPAS } from "@/lib/hub-proyecto";
import { createSupabaseBrowser } from "@/lib/supabase/client";

export type HubCtx = { company: string | null; project: { stage: number | null } | null };
const Ctx = createContext<HubCtx>({ company: null, project: null });
export const useHub = () => useContext(Ctx);

type NavItem = { href: string; label: string; icon: LucideIcon };

function navFor(ctx: HubCtx): NavItem[] {
  const items: (NavItem | null)[] = [
    ctx.project
      ? { href: "/hub", label: "Proyecto", icon: MapIcon }
      : { href: "/hub", label: "Resumen", icon: LayoutGrid },
    { href: "/hub/documentos", label: "Documentos", icon: FileText },
    { href: "/hub/credenciales", label: "Accesos", icon: KeyRound },
    { href: "/hub/partners", label: "Partners", icon: Handshake },
    // El chequeo de salud del negocio no aplica mientras el proyecto se implementa (vuelve desde la entrega).
    ctx.project && (ctx.project.stage ?? 0) >= 9 ? { href: "/hub/salud", label: "Salud del negocio", icon: Activity } : null,
  ];
  return items.filter((i): i is NavItem => i !== null);
}

/**
 * Shell del Hub: menú lateral (en celular, barra inferior) + gate de suscripción centralizado.
 * Si la suscripción no está activa, muestra el acceso en pausa en CUALQUIER página del Hub.
 * `children` puede ser una función que recibe el contexto (empresa y proyecto).
 */
export function HubShell({ children }: { children: ReactNode | ((ctx: HubCtx) => ReactNode) }) {
  const pathname = usePathname();
  const [ctx, setCtx] = useState<HubCtx>({ company: null, project: null });
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      // Vuelta de MercadoPago: confirmar la suscripción.
      const preapprovalId = new URLSearchParams(window.location.search).get("preapproval_id");
      if (preapprovalId) {
        await fetch("/api/hub/subscribe", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preapprovalId }),
        }).catch(() => {});
        window.history.replaceState({}, "", window.location.pathname);
      }
      try {
        const d = await (await fetch("/api/hub/me")).json();
        setCtx({ company: d.company_name ?? null, project: d.project ?? null });
        setStatus(d.subscription_status ?? "suspended");
      } catch {
        setStatus("suspended");
      }
    }
    init();
  }, []);

  async function logout() {
    await createSupabaseBrowser().auth.signOut();
    window.location.assign("/hub/login");
  }

  const nav = navFor(ctx);
  const isActive = (href: string) => pathname === href || (href === "/hub" && pathname === "/hub/proyecto");
  const stage = ctx.project?.stage ?? null;

  return (
    <Ctx.Provider value={ctx}>
      <div className="run-hub md:grid md:grid-cols-[256px_1fr]">
        {/* Menú lateral (escritorio) */}
        <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-ink-soft px-4 py-6 md:flex">
          <Link href="/hub" className="flex items-center gap-2.5 px-2" aria-label="Business Hub — inicio">
            <Logo size={30} />
            <span className="text-xs text-faint">Business Hub</span>
          </Link>

          <div className="mt-8 px-2">
            <p className="truncate text-[15px] font-medium">{ctx.company ?? "Tu empresa"}</p>
            {stage && (
              <p className="mt-2 flex items-center gap-2 text-xs text-muted">
                <StagePin n={stage} state="now" size={18} />
                Etapa {stage} · {ETAPAS[stage - 1]}
              </p>
            )}
          </div>

          <nav className="mt-8 flex flex-col gap-1" aria-label="Secciones">
            {nav.map((n) => {
              const active = isActive(n.href);
              const Icon = n.icon;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    active ? "bg-surface-2 text-fg ring-1 ring-line" : "text-muted hover:bg-surface hover:text-fg"
                  }`}
                >
                  <Icon size={16} strokeWidth={1.5} className={active ? "text-accent" : ""} />
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto flex flex-col gap-1 border-t border-line pt-4">
            <a href="mailto:hola@run72.app" className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted transition-colors hover:bg-surface hover:text-fg">
              <Mail size={16} strokeWidth={1.5} /> hola@run72.app
            </a>
            <button onClick={logout} className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-muted transition-colors hover:bg-surface hover:text-fg">
              <LogOut size={16} strokeWidth={1.5} /> Salir
            </button>
          </div>
        </aside>

        {/* Encabezado (celular) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-ink/90 px-5 backdrop-blur md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <Logo size={26} />
            <span className="truncate text-sm text-muted">{ctx.company ?? "Business Hub"}</span>
          </div>
          <button onClick={logout} aria-label="Salir" className="-mr-2 flex size-9 items-center justify-center rounded-lg text-muted hover:text-fg">
            <LogOut size={18} strokeWidth={1.5} />
          </button>
        </header>

        <main className="min-w-0 px-5 pb-28 pt-6 md:px-10 md:pb-16 md:pt-10">
          <div className="mx-auto max-w-[1180px]">
            {status === null ? (
              <p className="py-24 text-center text-sm text-faint">Cargando…</p>
            ) : status === "active" ? (
              typeof children === "function" ? children(ctx) : children
            ) : (
              <Suspended status={status} />
            )}
          </div>
        </main>

        {/* Barra inferior (celular) */}
        <nav
          className="fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
          style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
          aria-label="Secciones"
        >
          {nav.map((n) => {
            const active = isActive(n.href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${active ? "text-fg" : "text-faint"}`}
              >
                <Icon size={20} strokeWidth={1.5} className={active ? "text-accent" : ""} />
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </Ctx.Provider>
  );
}

function Suspended({ status }: { status: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subscribe() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/hub/subscribe", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.init_point) throw new Error(data.error ?? "No se pudo iniciar la suscripción.");
      window.location.assign(data.init_point);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-line bg-surface p-8">
      <span className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-muted">
        <Lock size={18} strokeWidth={1.5} />
      </span>
      <h1 className="mt-5 font-display text-2xl font-medium tracking-tight">
        Tu acceso está {status === "cancelled" ? "cancelado" : "en pausa"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Tus datos están guardados. Para volver a entrar, activá tu suscripción mensual.
      </p>
      <button
        type="button"
        onClick={subscribe}
        disabled={busy}
        className="mt-6 h-11 w-full rounded-lg bg-fg text-sm font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Abriendo Mercado Pago…" : "Activar suscripción"}
      </button>
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      <p className="mt-5 text-xs text-faint">
        ¿Dudas? Escribinos a{" "}
        <a href="mailto:hola@run72.app" className="text-muted underline underline-offset-4 hover:text-fg">
          hola@run72.app
        </a>
      </p>
    </div>
  );
}
