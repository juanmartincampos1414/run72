"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText, KeyRound, Map, PenLine, Users } from "lucide-react";
import { HubAccesoAdmin, HubProyectoAdmin } from "@/components/admin/HubProyectoAdmin";
import { AcuerdosManager } from "@/components/admin/AcuerdosAdmin";
import { CredentialsManager, DocumentsManager } from "@/components/admin/HubArchivosAdmin";

type Company = { user_id: string; company_name: string | null; email: string | null };

const TABS = [
  { k: "proyecto", t: "Proyecto", I: Map, C: HubProyectoAdmin },
  { k: "personas", t: "Quién entra", I: Users, C: HubAccesoAdmin },
  { k: "accesos", t: "Accesos guardados", I: KeyRound, C: CredentialsManager },
  { k: "acuerdos", t: "Acuerdos", I: PenLine, C: AcuerdosManager },
  { k: "documentos", t: "Documentos", I: FileText, C: DocumentsManager },
] as const;

/** Espacio del Business Hub de un cliente, del lado de RUN. */
export default function AdminHubEmpresaPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  const [company, setCompany] = useState<Company | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["k"]>("proyecto");
  useEffect(() => {
    fetch("/api/admin/hub")
      .then((r) => (r.ok ? r.json() : { companies: [] }))
      .then((d) => setCompany((d.companies as Company[]).find((c) => c.user_id === userId) ?? null))
      .catch(() => {});
  }, [userId]);
  const { C } = TABS.find((x) => x.k === tab)!;

  return (
    <div>
      <Link href="/admin/hub" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft size={16} strokeWidth={1.5} /> Business Hub</Link>
      <h1 className="mt-3 font-display text-2xl font-medium tracking-tight">{company?.company_name || company?.email || "Empresa"}</h1>
      <div role="tablist" className="mt-5 flex gap-6 overflow-x-auto border-b border-line">
        {TABS.map(({ k, t, I }) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 text-sm transition-colors ${tab === k ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}>
            <I size={16} strokeWidth={1.5} /> {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-8 max-w-6xl"><C key={tab} userId={userId} /></div>
    </div>
  );
}
