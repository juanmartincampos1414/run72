import type { Metadata } from "next";
import { CuentaCorriente } from "@/components/admin/CuentaCorriente";

export const metadata: Metadata = {
  title: "Cuenta corriente · RUN",
  robots: { index: false, follow: false },
};

export default async function CuentaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CuentaCorriente accountId={id} />;
}
