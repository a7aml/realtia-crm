"use client";

import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { isPlainRowClick } from "@/components/list/row-click";
import {
  type RowSelection,
  selectionColumn,
} from "@/components/list/selection-column";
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
import { formatDate, formatPhone } from "@/lib/format";
import { CLIENT_STATUS } from "@/lib/status-colors";
import {
  CLIENTS_BASE_PATH,
  type ClientListItem,
  type ClientSort,
  type ClientsMode,
  clientName,
  INTENT_LABELS,
} from "../types";
import { ClientActionsMenu } from "./client-actions-menu";

export type ClientTableSort = TableSort<ClientSort>;

interface ColumnOptions {
  mode: ClientsMode;
  sort: ClientTableSort;
  onSort: (sort: ClientTableSort) => void;
  onEdit: (client: ClientListItem) => void;
  /** Admin lists: rows picked for a reassignment. */
  selection?: RowSelection;
}

const LINK_CLASS =
  "rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function buildColumns({
  mode,
  sort,
  onSort,
  onEdit,
  selection,
}: ColumnOptions): ColumnDef<ClientListItem>[] {
  const columns: ColumnDef<ClientListItem>[] = [
    ...(selection ? [selectionColumn<ClientListItem>(selection)] : []),
    {
      id: "name",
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
          href={`${CLIENTS_BASE_PATH[mode]}/${row.original.id}`}
          className={LINK_CLASS}
        >
          {clientName(row.original)}
        </Link>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => {
        const status = CLIENT_STATUS[row.original.status];
        return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
      },
    },
    {
      id: "intent",
      header: "Looking for",
      cell: ({ row }) => INTENT_LABELS[row.original.intent],
    },
    {
      id: "contact",
      header: "Contact",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span>{row.original.email ?? "—"}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {row.original.phone ? formatPhone(row.original.phone) : ""}
          </span>
        </div>
      ),
    },
    {
      id: "source",
      header: "Source",
      cell: ({ row }) => row.original.leadSourceName ?? "—",
    },
  ];
  if (mode === "admin") {
    columns.push({
      id: "agent",
      header: "Agent",
      cell: ({ row }) => {
        const { agent } = row.original;
        return agent ? (
          <Link href={`/admin/agents/${agent.id}`} className={LINK_CLASS}>
            {clientName(agent)}
          </Link>
        ) : (
          "Unassigned"
        );
      },
    });
  }
  columns.push({
    id: "createdAt",
    header: () => (
      <SortHeader
        label="Added"
        column="createdAt"
        current={sort}
        onSort={onSort}
      />
    ),
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatDate(row.original.createdAt)}
      </span>
    ),
  });
  if (mode === "agent") {
    columns.push({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <ClientActionsMenu
            client={row.original}
            showViewLink
            onEdit={() => onEdit(row.original)}
          />
        </div>
      ),
    });
  }
  return columns;
}

export function ClientsTable({
  clients,
  isFetching,
  ...options
}: ColumnOptions & { clients: ClientListItem[]; isFetching: boolean }) {
  const router = useRouter();
  const basePath = CLIENTS_BASE_PATH[options.mode];
  // TanStack Table can't be memoized by the React Compiler; the lint rule
  // only warns about that, and this component doesn't rely on memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: clients,
    columns: buildColumns(options),
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    getRowId: (client) => client.id,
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
                  router.push(`${basePath}/${row.id}`);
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
