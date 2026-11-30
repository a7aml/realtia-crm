import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportView } from "@/features/reports/components/report-view";
import { reportInfo } from "@/features/reports/report-catalog";

/** reports.md §2: agent performance is for admins only. */
const available = (report: string) => {
  const info = reportInfo(report);
  return info && !info.adminOnly ? info : undefined;
};

export async function generateMetadata({
  params,
}: PageProps<"/reports/[report]">): Promise<Metadata> {
  const { report } = await params;
  return { title: available(report)?.title ?? "Reports" };
}

export default async function ReportPage({
  params,
}: PageProps<"/reports/[report]">) {
  const { report } = await params;
  const info = available(report);
  if (!info) notFound();
  return <ReportView type={info.type} mode="agent" />;
}
