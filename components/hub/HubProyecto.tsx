"use client";

import { useEffect, useState } from "react";
import { HubShell } from "./HubShell";
import { ProyectoVista } from "./ProyectoVista";
import type { Project } from "@/lib/hub-proyecto";

export function HubProyecto() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  useEffect(() => {
    fetch("/api/hub/project")
      .then((r) => (r.ok ? r.json() : { projects: [] }))
      .then((d) => setProjects(d.projects ?? []))
      .catch(() => setProjects([]));
  }, []);

  return (
    <HubShell>
      <div className="container-x py-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Tu proyecto</h1>
        <p className="mt-1 text-sm text-muted">En qué etapa está, qué falta y qué necesitamos de vos.</p>
        <div className="mt-8 space-y-12">
          {projects === null && <p className="text-sm text-faint">Cargando…</p>}
          {projects?.length === 0 && <p className="text-sm text-faint">Todavía no hay información del proyecto para mostrarte.</p>}
          {projects?.map((p) => <ProyectoVista key={p.id} project={p} mostrarEtapa={p.share_overview} />)}
        </div>
      </div>
    </HubShell>
  );
}
