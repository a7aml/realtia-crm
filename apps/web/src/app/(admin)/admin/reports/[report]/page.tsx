import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportView } from "@/features/reports/components/report-view";
import { reportInfo } from "@/features/reports/report-catalog";

const available = (report: string) => {
  const info = reportInfo(report);
  return info ? info : undefined;
};

export async function generateMetadata({
  params,
}: PageProps<"/admin/reports/[report]">): Promise<Metadata> {
  const { report } = await params;
  return { title: available(report)?.title ?? "Reports" };
}

export default async function AdminReportPage({
  params,
}: PageProps<"/admin/reports/[report]">) {
  const { report } = await params;
  const info = available(report);
  if (!info) notFound();
  return <ReportView type={info.type} mode="admin" />;
}
