import type { Metadata } from "next";
import { HubDashboard } from "@/components/hub/HubDashboard";

export const metadata: Metadata = {
  title: "Business Hub — Salud del negocio",
  description: "Chequeo de lo básico de tu negocio.",
  robots: { index: false, follow: false },
};

export default function HubSaludPage() {
  return <HubDashboard />;
}
