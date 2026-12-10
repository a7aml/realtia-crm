"use client";

import { Download, FileDown } from "lucide-react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import { actionLabel, entityLabel } from "@/features/audit-log/labels";
import { formatCount, formatLogTime } from "@/lib/format";
import type { StatusTone } from "@/lib/status-colors";
import { describeReportError, EXPORT_FAILURES } from "../error-messages";
import { useDownloadExport, useExports } from "../hooks/use-reports";
import { type ReportMode, reportInfo, reportsBase } from "../report-catalog";
import type { ExportItem, ExportStatus } from "../types";

const STATUS: Record<ExportStatus, { label: string; tone: StatusTone }> = {
  QUEUED: { label: "Queued", tone: "neutral" },
  RUNNING: { label: "Building", tone: "info" },
  READY: { label: "Ready", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
  EXPIRED: { label: "Expired", tone: "neutral" },
};

/** A report's title, or "Audit log" for the audit log export. */
const exportTitle = (type: string) =>
  type === "audit-log" ? "Audit log" : (reportInfo(type)?.title ?? type);

const PERIOD_LABELS: Record<string, string> = {
  "this-month": "This month",
  "last-month": "Last month",
  "this-quarter": "This quarter",
  "this-year": "This year",
  "all-time": "All time",
};
const TYPE_LABELS: Record<string, string> = { SALE: "Sale", RENT: "Rent" };

/** "This month · Sale · Tan Wei", in plain words. */
function useFilterSummary(mode: ReportMode) {
  const agents = useAgentOptions();
  return (filters: ExportItem["filters"]) => {
    const parts = [
      filters.period === "custom"
        ? `${filters.from ?? "?"} to ${filters.to ?? "?"}`
        : (PERIOD_LABELS[filters.period ?? "this-month"] ?? filters.period),
    ];
    if (filters.dealType)
      parts.push(TYPE_LABELS[filters.dealType] ?? filters.dealType);
    // Audit log exports (audit-log.md §6).
    if (filters.entityType) parts.push(entityLabel(filters.entityType));
    if (filters.action) parts.push(actionLabel(filters.action));
    if (filters.actorId === "system") parts.push("System");
    if (mode === "admin" && filters.agentId) {
      parts.push(
        agents.data?.find((agent) => agent.value === filters.agentId)?.label ??
          "One agent",
      );
    }
    return parts.join(" · ");
  };
}

function StatusCell({ item }: { item: ExportItem }) {
  const meta = STATUS[item.status];
  return (
    <div className="flex flex-col gap-1">
      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
      {item.status === "FAILED" && item.error && (
        <span className="text-xs text-muted-foreground">
          {EXPORT_FAILURES[item.error] ?? EXPORT_FAILURES.EXPORT_FAILED}
        </span>
      )}
    </div>
  );
}

/**
 * The user's own exports (reports.md §4): status refreshes on its own while
 * one is queued or building; a ready file downloads through a 5-minute link.
 */
export function ExportsView({ mode }: { mode: ReportMode }) {
  const query = useExports();
  const download = useDownloadExport();
  const summarize = useFilterSummary(mode);

  const onDownload = (id: string) =>
    download.mutate(id, {
      onError: (error) => toast.error(describeReportError(error).message),
    });

  let body: React.ReactNode;
  if (query.error && query.data === undefined) {
    body = (
      <SectionError error={query.error} onRetry={() => void query.refetch()} />
    );
  } else if (query.data === undefined) {
    body = <TableSkeleton label="Loading exports" />;
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon={FileDown}
        title="No exports yet"
        description="Open a report and choose Export CSV."
        action={
          <Button variant="outline" render={<Link href={reportsBase(mode)} />}>
            Open reports
          </Button>
        }
      />
    );
  } else {
    body = (
      <div className="rounded-lg border bg-card">
        <Table>
          <caption className="sr-only">Your exports, newest first</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Report</TableHead>
              <TableHead>Filters</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Rows</TableHead>
              <TableHead>Requested</TableHead>
              <TableHead>
                <span className="sr-only">Download</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">
                  {exportTitle(item.reportType)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {summarize(item.filters)}
                </TableCell>
                <TableCell>
                  <StatusCell item={item} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {item.rowCount === null ? "—" : formatCount(item.rowCount)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatLogTime(item.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  {item.status === "READY" && (
                    <Button
                      variant="outline"
                      onClick={() => onDownload(item.id)}
                      disabled={download.isPending}
                      aria-label={`Download ${exportTitle(item.reportType)} export`}
                    >
                      <Download aria-hidden="true" />
                      Download
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href={reportsBase(mode)}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Reports
        </Link>
        <h1 className="text-2xl font-semibold">Exports</h1>
        <p className="text-sm text-muted-foreground">
          CSV files of your report tables. Files are kept for 7 days.
        </p>
      </div>
      <div aria-live="polite">{body}</div>
    </div>
  );
}
