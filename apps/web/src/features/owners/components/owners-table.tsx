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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCount, formatDate, formatPhone } from "@/lib/format";
import {
  OWNER_TYPE_LABELS,
  OWNERS_BASE_PATH,
  type OwnerListItem,
  type OwnerSort,
  type OwnersMode,
  ownerName,
} from "../types";
import { OwnerActionsMenu } from "./owner-actions-menu";

export type OwnerTableSort = TableSort<OwnerSort>;

interface ColumnOptions {
  mode: OwnersMode;
  sort: OwnerTableSort;
  onSort: (sort: OwnerTableSort) => void;
  onEdit: (owner: OwnerListItem) => void;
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
}: ColumnOptions): ColumnDef<OwnerListItem>[] {
  const columns: ColumnDef<OwnerListItem>[] = [
    ...(selection ? [selectionColumn<OwnerListItem>(selection)] : []),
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
          href={`${OWNERS_BASE_PATH[mode]}/${row.original.id}`}
          className={LINK_CLASS}
        >
          {ownerName(row.original)}
        </Link>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: ({ row }) => OWNER_TYPE_LABELS[row.original.type],
    },
    {
      id: "email",
      header: "Email",
      cell: ({ row }) => row.original.email ?? "—",
    },
    {
      id: "phone",
      header: "Phone",
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {row.original.phone ? formatPhone(row.original.phone) : "—"}
        </span>
      ),
    },
    {
      id: "properties",
      header: () => <span className="block text-right">Properties</span>,
      cell: ({ row }) => (
        <span className="block text-right tabular-nums">
          {formatCount(row.original.propertyCount)}
        </span>
      ),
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
            {ownerName(agent)}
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
      <span className="tabular-nums">{formatDate(row.original.createdAt)}</span>
    ),
  });
  if (mode === "agent") {
    columns.push({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <OwnerActionsMenu
            owner={row.original}
            showViewLink
            onEdit={() => onEdit(row.original)}
          />
        </div>
      ),
    });
  }
  return columns;
}

interface OwnersTableProps extends ColumnOptions {
  owners: OwnerListItem[];
  isFetching: boolean;
}

export function OwnersTable({
  owners,
  isFetching,
  ...options
}: OwnersTableProps) {
  const router = useRouter();
  const basePath = OWNERS_BASE_PATH[options.mode];
  // TanStack Table can't be memoized by the React Compiler; the lint rule
  // only warns about that, and this component doesn't rely on memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: owners,
    columns: buildColumns(options),
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    getRowId: (owner) => owner.id,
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
