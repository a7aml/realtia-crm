"use client";

import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type VisibilityState,
} from "@tanstack/react-table";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import { isPlainRowClick } from "@/components/list/row-click";
import {
  SortHeader,
  type TableSort as SharedTableSort,
} from "@/components/list/sort-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCount, formatDate, formatMoney, formatRate } from "@/lib/format";
import { ACCOUNT_STATUS } from "@/lib/status-colors";
import { type AgentListItem, type AgentSort, agentName } from "../types";
import { AgentActionsMenu } from "./agent-actions-menu";

export type TableSort = SharedTableSort<AgentSort>;

const RIGHT = "text-right tabular-nums";

export const COLUMN_LABELS: Record<string, string> = {
  email: "Email",
  phone: "Phone",
  licenseNumber: "License",
  commissionRates: "Commission (sale / rent)",
  status: "Status",
  activeDeals: "Active deals",
  wonThisMonth: "Won this month",
  lastLoginAt: "Last sign-in",
};

function buildColumns(
  sort: TableSort,
  onSort: (sort: TableSort) => void,
  onEdit: (agent: AgentListItem) => void,
): ColumnDef<AgentListItem>[] {
  return [
    {
      id: "name",
      enableHiding: false,
      header: () => (
        <SortHeader
          label="Name"
          column="name"
          current={sort}
          onSort={onSort}
          firstOrder="asc"
        />
      ),
      cell: ({ row }) => (
        <Link
          href={`/admin/agents/${row.original.id}`}
          className="font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 rounded-sm"
        >
          {agentName(row.original)}
        </Link>
      ),
    },
    { accessorKey: "email", header: "Email" },
    {
      accessorKey: "phone",
      header: "Phone",
      cell: ({ getValue }) => getValue<string | null>() ?? "—",
    },
    {
      accessorKey: "licenseNumber",
      header: "License",
      cell: ({ getValue }) => getValue<string | null>() ?? "—",
    },
    {
      id: "commissionRates",
      header: () => (
        <span className="block text-right">Commission (sale / rent)</span>
      ),
      cell: ({ row }) => {
        const { saleCommissionRate: sale, rentalCommissionRate: rent } =
          row.original;
        return (
          <span className={cn("block", RIGHT)}>
            {sale ? formatRate(sale) : "Default"} /{" "}
            {rent ? formatRate(rent) : "Default"}
          </span>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const status = ACCOUNT_STATUS[row.original.status];
        return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
      },
    },
    {
      accessorKey: "activeDeals",
      header: () => <span className="block text-right">Active deals</span>,
      cell: ({ row }) => (
        <span className={cn("block", RIGHT)}>
          {formatCount(row.original.activeDeals)}
        </span>
      ),
    },
    {
      accessorKey: "wonThisMonth",
      header: () => (
        <SortHeader
          label="Won this month"
          column="wonValue"
          current={sort}
          onSort={onSort}
          alignEnd
        />
      ),
      cell: ({ row }) => (
        <span className={cn("block", RIGHT)}>
          {formatMoney(row.original.wonThisMonth)}
        </span>
      ),
    },
    {
      accessorKey: "lastLoginAt",
      header: "Last sign-in",
      cell: ({ getValue }) => {
        const value = getValue<string | null>();
        return (
          <span className="tabular-nums">
            {value ? formatDate(value) : "Never"}
          </span>
        );
      },
    },
    {
      id: "actions",
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <AgentActionsMenu
            agent={row.original}
            showViewLink
            onEdit={() => onEdit(row.original)}
          />
        </div>
      ),
    },
  ];
}

interface AgentsTableProps {
  agents: AgentListItem[];
  sort: TableSort;
  onSort: (sort: TableSort) => void;
  onEdit: (agent: AgentListItem) => void;
  columnVisibility: VisibilityState;
  isFetching: boolean;
}

export function AgentsTable({
  agents,
  sort,
  onSort,
  onEdit,
  columnVisibility,
  isFetching,
}: AgentsTableProps) {
  const router = useRouter();
  // TanStack Table can't be memoized by the React Compiler; the lint rule
  // only warns about that, and this component doesn't rely on memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: agents,
    columns: buildColumns(sort, onSort, onEdit),
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    state: { columnVisibility },
    getRowId: (agent) => agent.id,
  });

  return (
    <div
      className="max-h-[70vh] overflow-auto rounded-lg border bg-card"
      aria-busy={isFetching}
    >
      <Table>
        <TableHeader className="sticky top-0 z-10 bg-card">
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id} className="px-4">
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody className={cn(isFetching && "opacity-60")}>
          {table.getRowModel().rows.map((row) => (
            <TableRow
              key={row.id}
              className="cursor-pointer"
              onClick={(event) => {
                if (isPlainRowClick(event))
                  router.push(`/admin/agents/${row.id}`);
              }}
            >
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className="px-4 py-2">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
