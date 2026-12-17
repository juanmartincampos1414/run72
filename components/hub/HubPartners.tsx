"use client";

import { useEffect, useMemo, useState } from "react";
import { Globe, Handshake, MessageCircle } from "lucide-react";
import { HubShell } from "./HubShell";

type Partner = {
  id: string;
  category: string;
  name: string;
  description: string | null;
  contact: string | null;
  website: string | null;
  whatsapp: string | null;
  notes: string | null;
};

export function HubPartners() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/hub/partners")
      .then((r) => r.json())
      .then((d) => setPartners(d.partners ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const byCategory = useMemo(() => {
    const m = new Map<string, Partner[]>();
    for (const p of partners) {
      const arr = m.get(p.category) ?? [];
      arr.push(p);
      m.set(p.category, arr);
    }
    return [...m.entries()];
  }, [partners]);

  return (
    <HubShell>
      <div className="flex flex-col gap-8">
        <header>
          <h1 className="font-display text-[28px] font-medium tracking-tight md:text-[36px]">Partners</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-muted">Proveedores de confianza que recomendamos para lo que necesite tu negocio</p>
        </header>

        {loading ? (
          <p className="py-16 text-center text-sm text-faint">Cargando…</p>
        ) : partners.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-muted"><Handshake size={20} strokeWidth={1.5} /></span>
            <p className="mt-4 text-[15px]">Pronto vas a ver acá nuestros partners</p>
          </div>
        ) : (
          byCategory.map(([category, list]) => (
            <section key={category}>
              <h2 className="font-display text-xl font-medium tracking-tight">{category}</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((p) => (
                  <li key={p.id} className="flex flex-col rounded-xl border border-line bg-surface p-5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-medium ring-1 ring-line" aria-hidden>
                        {p.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <p className="text-[15px] font-medium leading-snug">{p.name}</p>
                    </div>
                    {p.description && <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{p.description}</p>}
                    {p.notes && <p className="mt-2 text-xs leading-relaxed text-faint">{p.notes}</p>}
                    {p.contact && <p className="mt-3 text-sm text-muted">{p.contact}</p>}
                    {(p.website || p.whatsapp) && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {p.whatsapp && (
                          <a href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium transition-colors hover:bg-surface-2">
                            <MessageCircle size={14} strokeWidth={1.5} /> WhatsApp
                          </a>
                        )}
                        {p.website && (
                          <a href={hrefOf(p.website)} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium transition-colors hover:bg-surface-2">
                            <Globe size={14} strokeWidth={1.5} /> Sitio web
                          </a>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </HubShell>
  );
}

function hrefOf(url: string): string {
  return /^https?:\/\//.test(url) ? url : `https://${url}`;
}
