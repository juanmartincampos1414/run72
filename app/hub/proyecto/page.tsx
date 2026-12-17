import type { Metadata } from "next";
import { HubProyecto } from "@/components/hub/HubProyecto";

export const metadata: Metadata = {
  title: "Business Hub — Proyecto",
  description: "Estado de tu proyecto con RUN.",
  robots: { index: false, follow: false },
};

export default function HubProyectoPage() {
  return <HubProyecto />;
}
