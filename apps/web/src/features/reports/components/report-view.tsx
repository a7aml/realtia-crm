"use client";

import { Download, FileDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { describeReportError } from "../error-messages";
import { useCreateExport, useReport } from "../hooks/use-reports";
import {
  exportsHref,
  REPORTS,
  type ReportInfo,
  type ReportMode,
  reportInfo,
  reportsBase,
} from "../report-catalog";
import type { ReportFilters, ReportType, TableWindow } from "../types";
import {
  INITIAL_REPORT_FILTERS,
  isRangeComplete,
  ReportFiltersBar,
} from "./report-filters";
import { ReportTable } from "./report-table";
import { ReportTop } from "./report-top";

const PAGE_SIZE = 20;

const EMPTY_TABLE: Partial<Record<ReportInfo["type"], string>> = {
  sales: "No deals won in this period",
  pipeline: "No stuck deals",
  agents: "No agents to show",
  listings: "No live listings in this period",
  viewings: "No viewings in this period",
  commissions: "No commissions in this period",
};

function ExportButton({
  info,
  filters,
  mode,
  disabled,
}: {
  info: ReportInfo;
  filters: ReportFilters;
  mode: ReportMode;
  disabled: boolean;
}) {
  const create = useCreateExport();
  const onExport = () =>
    create.mutate(
      { type: info.type, filters },
      {
        onSuccess: () =>
          toast.success("Export started", {
            description: "It will be ready on the exports page in a moment.",
            action: {
              label: "View exports",
              onClick: () => window.location.assign(exportsHref(mode)),
            },
          }),
        onError: (error) => toast.error(describeReportError(error).message),
      },
    );
  return (
    <Button
      variant="outline"
      onClick={onExport}
      disabled={disabled || create.isPending}
    >
      <Download aria-hidden="true" />
      {create.isPending ? "Starting export…" : "Export CSV"}
    </Button>
  );
}

/**
 * One report (reports.md §3): filters, then summary and charts, then the
 * table with "Export CSV" for the same filters.
 */
export function ReportView({
  type,
  mode,
}: {
  type: ReportType;
  mode: ReportMode;
}) {
  const info = reportInfo(type) ?? REPORTS[0]!;
  const [filters, setFilters] = useState<ReportFilters>(INITIAL_REPORT_FILTERS);
  const [tableWindow, setTableWindow] = useState<TableWindow>({
    page: 1,
    pageSize: PAGE_SIZE,
    sort: "",
    order: "desc",
  });
  // An incomplete custom range keeps the last figures until it is valid.
  const enabled = isRangeComplete(filters);
  const query = useReport(info.type, filters, tableWindow, enabled);
  const onFilters = (next: ReportFilters) => {
    setFilters(next);
    setTableWindow((current) => ({ ...current, page: 1 }));
  };

  let body: React.ReactNode;
  if (query.error && query.data === undefined) {
    body = (
      <SectionError error={query.error} onRetry={() => void query.refetch()} />
    );
  } else if (query.data === undefined) {
    body = (
      <>
        <Skeleton className="h-28 w-full" aria-label="Loading figures" />
        <TableSkeleton label={`Loading ${info.title.toLowerCase()} table`} />
      </>
    );
  } else if (query.data.table.total === 0) {
    body = (
      <>
        <ReportTop result={query.data} />
        <EmptyState
          icon={info.icon}
          title={EMPTY_TABLE[info.type] ?? "Nothing in this period"}
          description="Try a longer period or clear the filters."
        />
      </>
    );
  } else {
    body = (
      <>
        <ReportTop result={query.data} />
        <ReportTable
          table={query.data.table}
          sorts={info.sorts}
          window={tableWindow}
          onWindow={setTableWindow}
          caption={`${info.title} report`}
        />
      </>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Link
              href={reportsBase(mode)}
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Reports
            </Link>
            <h1 className="text-2xl font-semibold">{info.title}</h1>
            <p className="text-sm text-muted-foreground">{info.description}</p>
          </div>
          <ExportButton
            info={info}
            filters={filters}
            mode={mode}
            disabled={!enabled}
          />
        </div>
        <ReportFiltersBar
          value={filters}
          onChange={onFilters}
          showAgent={mode === "admin"}
        />
      </div>
      <div
        className="flex flex-col gap-6"
        aria-busy={query.isFetching}
        aria-live="polite"
      >
        {body}
      </div>
    </div>
  );
}

/** The list of reports (only those the viewer may open). */
export function ReportsHub({ mode }: { mode: ReportMode }) {
  const reports = REPORTS.filter(
    (report) => mode === "admin" || !report.adminOnly,
  );
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Reports</h1>
          <p className="text-sm text-muted-foreground">
            {mode === "admin"
              ? "Figures for the whole agency, or one agent."
              : "Your own figures: deals, listings, viewings and commissions."}
          </p>
        </div>
        <Button variant="outline" render={<Link href={exportsHref(mode)} />}>
          <FileDown aria-hidden="true" />
          My exports
        </Button>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {reports.map((report) => {
          const Icon = report.icon;
          return (
            <li key={report.type}>
              <Link
                href={`${reportsBase(mode)}/${report.type}`}
                className="flex h-full flex-col gap-2 rounded-lg border bg-card p-5 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Icon
                  className="size-5 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="font-medium">{report.title}</span>
                <span className="text-sm text-muted-foreground">
                  {report.description}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
