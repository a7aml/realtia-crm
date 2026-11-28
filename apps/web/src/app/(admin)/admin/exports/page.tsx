import type { Metadata } from "next";
import { ExportsView } from "@/features/reports/components/exports-view";

export const metadata: Metadata = { title: "Exports" };

export default function AdminExportsPage() {
  return <ExportsView mode="admin" />;
}
