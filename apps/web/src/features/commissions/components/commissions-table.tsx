"use client";

import Link from "next/link";
import { cn } from "cn";
import { SortHeader, type TableSort } from "@/components/list/sort-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatMoney, formatRate } from "@/lib/format";
import { COMMISSION_STATUS } from "@/lib/status-colors";
import {
  BASIS_LABELS,
  type Commission,
  type CommissionSort,
  type CommissionsMode,
  personName,
} from "../types";

const LINK_CLASS =
  "rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";
const RIGHT = "text-right tabular-nums";

interface CommissionsTableProps {
  commissions: Commission[];
  mode: CommissionsMode;
  sort: TableSort<CommissionSort>;
  onSort: (sort: TableSort<CommissionSort>) => void;
  selected: Set<string>;
  onSelect: (ids: string[], checked: boolean) => void;
  onOpen: (id: string) => void;
  isFetching: boolean;
}

/** The commissions table (commissions.md §5); admins can select rows. */
export function CommissionsTable({
  commissions,
  mode,
  sort,
  onSort,
  selected,
  onSelect,
  onOpen,
  isFetching,
}: CommissionsTableProps) {
  const isAdmin = mode === "admin";
  const dealBase = isAdmin ? "/admin/deals" : "/deals";
  const ids = commissions.map((commission) => commission.id);
  const selectedHere = ids.filter((id) => selected.has(id)).length;

  return (
    <div
      className={cn(
        "overflow-x-auto rounded-lg border",
        isFetching && "opacity-60",
      )}
      aria-busy={isFetching}
    >
      <Table>
        <TableHeader>
          <TableRow>
            {isAdmin && (
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select every commission on this page"
                  checked={selectedHere > 0 && selectedHere === ids.length}
                  indeterminate={selectedHere > 0 && selectedHere < ids.length}
                  onCheckedChange={(checked) => onSelect(ids, checked)}
                />
              </TableHead>
            )}
            {isAdmin && <TableHead>Agent</TableHead>}
            <TableHead>Deal</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Final value</TableHead>
            <TableHead className="text-right">Rate</TableHead>
            <TableHead>
              <SortHeader
                label="Amount"
                column="amount"
                current={sort}
                onSort={onSort}
                alignEnd
              />
            </TableHead>
            <TableHead>
              <SortHeader
                label="Status"
                column="status"
                current={sort}
                onSort={onSort}
                firstOrder="asc"
              />
            </TableHead>
            <TableHead>
              <SortHeader
                label="Won"
                column="wonAt"
                current={sort}
                onSort={onSort}
              />
            </TableHead>
            <TableHead>Paid</TableHead>
            <TableHead>Reference</TableHead>
            <TableHead className="w-20">
              <span className="sr-only">Details</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {commissions.map((commission) => {
            const status = COMMISSION_STATUS[commission.status];
            return (
              <TableRow
                key={commission.id}
                data-state={
                  selected.has(commission.id) ? "selected" : undefined
                }
              >
                {isAdmin && (
                  <TableCell>
                    <Checkbox
                      aria-label={`Select the commission on ${commission.deal.propertyTitle}`}
                      checked={selected.has(commission.id)}
                      onCheckedChange={(checked) =>
                        onSelect([commission.id], checked)
                      }
                    />
                  </TableCell>
                )}
                {isAdmin && (
                  <TableCell>{personName(commission.agent)}</TableCell>
                )}
                <TableCell className="max-w-64">
                  <Link
                    href={`${dealBase}/${commission.deal.id}`}
                    className={cn(LINK_CLASS, "block truncate")}
                  >
                    {commission.deal.propertyTitle}
                  </Link>
                  <span className="block truncate text-xs text-muted-foreground">
                    {commission.deal.clientName}
                  </span>
                </TableCell>
                <TableCell>
                  {commission.basis ? BASIS_LABELS[commission.basis] : "—"}
                </TableCell>
                <TableCell className={RIGHT}>
                  {commission.deal.finalValue
                    ? formatMoney(commission.deal.finalValue)
                    : "—"}
                </TableCell>
                <TableCell className={RIGHT}>
                  {commission.rate ? formatRate(commission.rate) : "—"}
                </TableCell>
                <TableCell className={cn(RIGHT, "font-medium")}>
                  {formatMoney(commission.amount)}
                </TableCell>
                <TableCell>
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                </TableCell>
                <TableCell className="tabular-nums">
                  {commission.wonAt ? formatDate(commission.wonAt) : "—"}
                </TableCell>
                <TableCell className="tabular-nums">
                  {commission.paidAt ? formatDate(commission.paidAt) : "—"}
                </TableCell>
                <TableCell>{commission.paymentReference ?? "—"}</TableCell>
                <TableCell>
                  <Button variant="ghost" onClick={() => onOpen(commission.id)}>
                    Details
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
