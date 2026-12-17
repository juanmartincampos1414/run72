import type { Metadata } from "next";
import { HubHome } from "@/components/hub/HubHome";

export const metadata: Metadata = {
  title: "Business Hub — Tu negocio",
  description: "El centro de control de tu negocio.",
  robots: { index: false, follow: false },
};

export default function HubPage() {
  return <HubHome />;
}
