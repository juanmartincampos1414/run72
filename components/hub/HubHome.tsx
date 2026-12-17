"use client";

import { HubShell } from "./HubShell";
import { ProyectoContenido } from "./HubProyecto";
import { SaludContenido } from "./HubDashboard";

/** Inicio del Hub: si hay un proyecto con RUN, se entra directo al proyecto; si no, a la salud del negocio. */
export function HubHome() {
  return <HubShell>{(ctx) => (ctx.project ? <ProyectoContenido /> : <SaludContenido />)}</HubShell>;
}

export function HubProyecto() {
  return <HubShell><ProyectoContenido /></HubShell>;
}
