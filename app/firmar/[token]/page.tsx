import type { Metadata } from "next";
import { Firmar } from "@/components/firma/Firmar";

export const metadata: Metadata = {
  title: "Firmar acuerdo",
  description: "Leé y firmá tu acuerdo con RUN.",
  robots: { index: false, follow: false },
  // El link es personal: no viaja como referencia a otros sitios.
  referrer: "no-referrer",
  openGraph: { title: "Acuerdo para firmar", description: "Enlace personal de RUN." },
};

export default async function FirmarPage({ params }: { params: Promise<{ token: string }> }) {
  return <Firmar token={(await params).token} />;
}
