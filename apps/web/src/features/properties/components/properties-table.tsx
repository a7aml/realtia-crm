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
import { formatDate } from "@/lib/format";
import { PROPERTY_STATUS } from "@/lib/status-colors";
import { formatFacts, formatListingPrice } from "../format";
import {
  LISTING_TYPE_LABELS,
  PROPERTIES_BASE_PATH,
  PROPERTY_TYPE_LABELS,
  type PropertiesMode,
  type PropertyListItem,
  type PropertySort,
} from "../types";
import { PropertyCover } from "./property-cover";

export type PropertyTableSort = TableSort<PropertySort>;

interface ColumnOptions {
  mode: PropertiesMode;
  sort: PropertyTableSort;
  onSort: (sort: PropertyTableSort) => void;
}

const LINK_CLASS =
  "rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function buildColumns({
  mode,
  sort,
  onSort,
}: ColumnOptions): ColumnDef<PropertyListItem>[] {
  const columns: ColumnDef<PropertyListItem>[] = [
    {
      id: "listing",
      header: "Listing",
      cell: ({ row }) => (
        <div className="flex min-w-64 items-center gap-3">
          <PropertyCover
            cover={row.original.cover}
            alt=""
            size="thumbnail"
            className="h-10 w-14 shrink-0 rounded-sm"
          />
          <div className="flex flex-col">
            <Link
              href={`${PROPERTIES_BASE_PATH[mode]}/${row.original.id}`}
              className={LINK_CLASS}
            >
              {row.original.title}
            </Link>
            <span className="text-xs text-muted-foreground">
              {[row.original.district, row.original.city]
                .filter(Boolean)
                .join(", ")}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {PROPERTY_TYPE_LABELS[row.original.propertyType]},{" "}
          {LISTING_TYPE_LABELS[row.original.listingType].toLowerCase()}
        </span>
      ),
    },
    {
      id: "facts",
      header: "Size",
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatFacts(row.original) || "—"}
        </span>
      ),
    },
    {
      id: "price",
      header: () => (
        <SortHeader
          label="Price"
          column="price"
          current={sort}
          onSort={onSort}
          alignEnd
        />
      ),
      cell: ({ row }) => (
        <span className="block text-right whitespace-nowrap tabular-nums">
          {formatListingPrice(row.original.price, row.original.listingType)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => {
        const status = PROPERTY_STATUS[row.original.status];
        return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
      },
    },
  ];
  // Agents see other agents' listings under "All listings" too.
  columns.push({
    id: "agent",
    header: "Agent",
    cell: ({ row }) => {
      const { agent, isMine } = row.original;
      if (isMine) return "You";
      if (!agent) return "—";
      const name = `${agent.firstName} ${agent.lastName}`;
      return mode === "admin" ? (
        <Link href={`/admin/agents/${agent.id}`} className={LINK_CLASS}>
          {name}
        </Link>
      ) : (
        name
      );
    },
  });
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
  return columns;
}

export function PropertiesTable({
  properties,
  isFetching,
  ...options
}: ColumnOptions & { properties: PropertyListItem[]; isFetching: boolean }) {
  const router = useRouter();
  const basePath = PROPERTIES_BASE_PATH[options.mode];
  // TanStack Table can't be memoized by the React Compiler; the lint rule
  // only warns about that, and this component doesn't rely on memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: properties,
    columns: buildColumns(options),
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    getRowId: (property) => property.id,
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
