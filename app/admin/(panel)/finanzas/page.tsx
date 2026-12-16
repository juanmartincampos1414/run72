import type { Metadata } from "next";
import { FinanzasDashboard } from "@/components/admin/FinanzasDashboard";

export const metadata: Metadata = {
  title: "Finanzas · RUN",
  robots: { index: false, follow: false },
};

export default function FinanzasPage() {
  return <FinanzasDashboard />;
}
