import type { SupabaseClient } from "@supabase/supabase-js";
import type { Project, ProjectItem } from "@/lib/hub-proyecto";

const PROJECT_COLS = "id, space_id, name, stage, headline, summary, share_overview, updated_at";
const ITEM_COLS = "id, project_id, section, title, detail, owner, status, when_label, url, shared, sort, updated_at";

/** Proyectos de un espacio con sus ítems ordenados. Solo servidor (service role). */
export async function loadProjects(admin: SupabaseClient, spaceId: string): Promise<Project[]> {
  const { data: projects } = await admin
    .from("hub_projects")
    .select(PROJECT_COLS)
    .eq("space_id", spaceId)
    .order("created_at", { ascending: true });
  const list = (projects ?? []) as Omit<Project, "items">[];
  if (list.length === 0) return [];
  const { data: items } = await admin
    .from("hub_project_items")
    .select(ITEM_COLS)
    .in("project_id", list.map((p) => p.id))
    .order("sort", { ascending: true })
    .order("created_at", { ascending: true });
  const byProject = new Map<string, ProjectItem[]>();
  for (const it of (items ?? []) as ProjectItem[]) {
    const arr = byProject.get(it.project_id) ?? [];
    arr.push(it);
    byProject.set(it.project_id, arr);
  }
  return list.map((p) => ({ ...p, items: byProject.get(p.id) ?? [] }));
}
