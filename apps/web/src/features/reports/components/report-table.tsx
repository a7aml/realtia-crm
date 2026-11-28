"use client";

import { cn } from "cn";
import { ListPagination } from "@/components/list/list-pagination";
import { SortHeader, type TableSort } from "@/components/list/sort-header";
import { StatusBadge } from "@/components/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LOST_REASON_LABELS, type LostReason } from "@/features/deals/types";
import { formatCount, formatDate, formatMoney } from "@/lib/format";
import {
  DEAL_STAGE,
  type DealStage,
  PROPERTY_STATUS,
  type PropertyStatus,
  VIEWING_STATUS,
  type ViewingStatus,
} from "@/lib/status-colors";
import type {
  CellValue,
  ReportColumn,
  ReportResult,
  TableWindow,
} from "../types";

const NUM = "text-right tabular-nums";
const TYPE_LABELS: Record<string, string> = { SALE: "Sale", RENT: "Rent" };

// Columns whose table key differs from the sort key the API takes.
const SORT_KEY: Record<string, string> = {
  finalValue: "value",
  expectedValue: "value",
};
// Text sorts A–Z on the first click; numbers and dates high first.
const TEXT_SORTS = new Set(["title"]);

/** Right-aligned when the column holds numbers in any row (empty cells too). */
const isNumeric = (column: ReportColumn, rows: Record<string, CellValue>[]) =>
  column.kind === "money" ||
  column.kind === "rate" ||
  rows.some((row) => typeof row[column.key] === "number");

/** One cell, in the shared formats (design rules §8). */
function Cell({
  column,
  row,
}: {
  column: ReportColumn;
  row: Record<string, CellValue>;
}) {
  const value = row[column.key] ?? null;
  if (value === null || value === "") {
    return <span className="text-muted-foreground">—</span>;
  }
  switch (column.kind) {
    case "money":
      return (
        <>
          {formatMoney({
            amount: String(value),
            currency: String(row.currency ?? "SGD"),
          })}
        </>
      );
    case "date":
      return <>{formatDate(String(value))}</>;
    case "rate":
      return <>{Math.round(Number(value) * 100)}%</>;
  }
  if (column.key === "stage") {
    const meta = DEAL_STAGE[value as DealStage];
    if (meta) return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
  }
  if (column.key === "status") {
    const meta =
      VIEWING_STATUS[value as ViewingStatus] ??
      PROPERTY_STATUS[value as PropertyStatus];
    if (meta) return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
  }
  if (column.key === "needsAttention") {
    return value === "yes" ? (
      <StatusBadge tone="warning">Needs attention</StatusBadge>
    ) : (
      <span className="text-muted-foreground">—</span>
    );
  }
  if (column.key === "reason") {
    return <>{LOST_REASON_LABELS[value as LostReason] ?? String(value)}</>;
  }
  if (column.key === "dealType" || column.key === "listingType") {
    return <>{TYPE_LABELS[String(value)] ?? String(value)}</>;
  }
  return <>{typeof value === "number" ? formatCount(value) : value}</>;
}

interface ReportTableProps {
  table: ReportResult["table"];
  /** The report's sortable keys; empty for whole-table reports. */
  sorts: string[];
  window: TableWindow;
  onWindow: (window: TableWindow) => void;
  caption: string;
}

/** A report's table: sortable where the API allows, paginated (§3). */
export function ReportTable({
  table,
  sorts,
  window,
  onWindow,
  caption,
}: ReportTableProps) {
  // The currency has its own column in the CSV; on screen it is in the amount.
  const columns = table.columns
    .filter((column) => column.key !== "currency")
    .map((column) => ({ ...column, numeric: isNumeric(column, table.rows) }));
  const current: TableSort<string> = {
    sort: window.sort || (sorts[0] ?? ""),
    order: window.order,
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border bg-card">
        <Table>
          <caption className="sr-only">{caption}</caption>
          <TableHeader>
            <TableRow>
              {columns.map((column) => {
                const sortKey = SORT_KEY[column.key] ?? column.key;
                const { numeric } = column;
                return (
                  // Long headers wrap, so wide tables still fit the page.
                  <TableHead
                    key={column.key}
                    className={cn("whitespace-normal", numeric && "text-right")}
                  >
                    {sorts.includes(sortKey) ? (
                      <SortHeader
                        label={column.header}
                        column={sortKey}
                        current={current}
                        firstOrder={TEXT_SORTS.has(sortKey) ? "asc" : "desc"}
                        alignEnd={numeric}
                        onSort={({ sort, order }) =>
                          onWindow({ ...window, sort, order, page: 1 })
                        }
                      />
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row, index) => (
              <TableRow key={String(row.id ?? index)}>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(column.numeric && NUM)}
                  >
                    <Cell column={column} row={row} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {sorts.length > 0 && table.total > window.pageSize && (
        <ListPagination
          page={window.page}
          pageSize={window.pageSize}
          total={table.total}
          onPage={(page) => onWindow({ ...window, page })}
        />
      )}
    </div>
  );
}
