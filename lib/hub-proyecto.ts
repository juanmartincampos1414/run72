/** RUN72 Business Hub — estado del proyecto (RUN ve todo; el cliente, solo lo compartido). */

export const ETAPAS = [
  "Propuesta",
  "Demo",
  "Contratación",
  "Desarrollo",
  "Auditoría técnica",
  "Auditoría independiente",
  "Implementación",
  "Aceptación",
  "Entrega",
  "Garantía",
] as const;

export const SECCIONES = {
  estado: "Qué está funcionando",
  pendiente: "Qué falta",
  cronograma: "Cronograma",
  decision: "Decisiones",
  enlace: "Enlaces",
  costo: "Costos",
} as const;
export type Seccion = keyof typeof SECCIONES;
export const SECCION_KEYS = Object.keys(SECCIONES) as Seccion[];

export const ESTADOS = { listo: "Listo", en_curso: "En curso", pendiente: "Pendiente", bloqueado: "Bloqueado" } as const;
export type EstadoItem = keyof typeof ESTADOS;
export const ESTADO_KEYS = Object.keys(ESTADOS) as EstadoItem[];

export type ProjectItem = {
  id: string;
  project_id: string;
  section: Seccion;
  title: string;
  detail: string | null;
  owner: string | null;
  status: EstadoItem;
  when_label: string | null;
  url: string | null;
  shared: boolean;
  sort: number;
  updated_at: string;
};

export type Project = {
  id: string;
  space_id: string;
  name: string;
  stage: number;
  headline: string | null;
  summary: string | null;
  share_overview: boolean;
  updated_at: string;
  items: ProjectItem[];
};

/** Texto corto validado (o null). */
export function txt(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
}

/** Solo http(s): nada de javascript: ni otros esquemas en enlaces que ve el cliente. */
export function safeUrl(v: unknown): string | null {
  const s = txt(v, 500);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Lo que ve el cliente: sin ítems no compartidos ni resumen si no está compartido. */
export function vistaCliente(p: Project): Project {
  return {
    ...p,
    headline: p.share_overview ? p.headline : null,
    summary: p.share_overview ? p.summary : null,
    items: p.items.filter((i) => i.shared),
  };
}

/** El ítem lo resuelve RUN (sola o con otros): "RUN", "RUN + contador"… El resto es del cliente. */
export function esDeRun(owner: string | null): boolean {
  return /^\s*RUN\b/i.test(owner ?? "");
}

/** Primer hito del cronograma que todavía no está listo (el próximo). */
export function proximoHito(p: Project): ProjectItem | null {
  return p.items.find((i) => i.section === "cronograma" && i.status !== "listo") ?? null;
}

/** "refrigeracionpacheco.com/ayuda" a partir de una URL, para mostrarla corta. */
export function urlCorta(url: string): string {
  try {
    const u = new URL(url);
    return (u.host.replace(/^www\./, "") + u.pathname).replace(/\/$/, "");
  } catch {
    return url;
  }
}
