import type { Metadata } from "next";
import { ReportsHub } from "@/features/reports/components/report-view";

export const metadata: Metadata = { title: "Reports" };

export default function AdminReportsPage() {
  return <ReportsHub mode="admin" />;
}
