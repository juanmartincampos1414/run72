"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { HubAccesoAdmin, HubProyectoAdmin } from "@/components/admin/HubProyectoAdmin";
import { CredentialsManager, DocumentsManager } from "@/components/admin/CuentaCorriente";

type Company = { user_id: string; company_name: string | null; email: string | null };

/** Espacio del Business Hub de un cliente, del lado de RUN. */
export default function AdminHubEmpresaPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  const [company, setCompany] = useState<Company | null>(null);
  useEffect(() => {
    fetch("/api/admin/hub")
      .then((r) => (r.ok ? r.json() : { companies: [] }))
      .then((d) => setCompany((d.companies as Company[]).find((c) => c.user_id === userId) ?? null));
  }, [userId]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/hub" className="text-sm text-muted hover:text-fg">← Business Hub</Link>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight">{company?.company_name || company?.email || "Empresa"}</h1>
        <p className="mt-1 text-sm text-muted">Lo que marques como visible lo ve el cliente en run72.app/hub, solo si su acceso está activo.</p>
      </div>
      <HubProyectoAdmin userId={userId} />
      <HubAccesoAdmin userId={userId} />
      <CredentialsManager userId={userId} />
      <DocumentsManager userId={userId} />
    </div>
  );
}
