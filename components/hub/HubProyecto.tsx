"use client";

import { useEffect, useState } from "react";
import { ProyectoVista } from "./ProyectoVista";
import type { Project } from "@/lib/hub-proyecto";

/** Contenido de la pestaña Proyecto (va dentro de HubShell): solo lo que RUN compartió. */
export function ProyectoContenido() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  useEffect(() => {
    fetch("/api/hub/project")
      .then((r) => (r.ok ? r.json() : { projects: [] }))
      .then((d) => setProjects(d.projects ?? []))
      .catch(() => setProjects([]));
  }, []);

  if (projects === null) return <p className="py-24 text-center text-sm text-faint">Cargando…</p>;
  if (projects.length === 0) {
    return <p className="py-24 text-center text-sm text-faint">Todavía no hay información del proyecto para mostrarte</p>;
  }
  return (
    <div className="flex flex-col gap-16">
      {projects.map((p) => <ProyectoVista key={p.id} project={p} mostrarEtapa={p.share_overview} />)}
    </div>
  );
}
