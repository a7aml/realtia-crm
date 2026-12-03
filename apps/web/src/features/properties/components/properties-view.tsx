"use client";

import { Building, LayoutGrid, Plus, Rows3, SearchX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/hooks/use-debounced";
import { cn } from "cn";
import { usePropertyList } from "../hooks/use-properties";
import type { PropertiesMode, PropertyListQuery } from "../types";
import { PropertiesGrid } from "./properties-grid";
import { type PropertyTableSort, PropertiesTable } from "./properties-table";
import { PropertiesToolbar } from "./properties-toolbar";

const PAGE_SIZE = 24;
const TYPING_DELAY_MS = 300;
type Layout = "table" | "grid";

const INITIAL_QUERY: PropertyListQuery = {
  page: 1,
  pageSize: PAGE_SIZE,
  search: "",
  status: "ALL",
  listingType: "ALL",
  propertyType: "ALL",
  minPrice: "",
  maxPrice: "",
  district: "",
  minBedrooms: "",
  listing: "mine",
  agentId: "ALL",
  sort: "createdAt",
  order: "desc",
};

const FILTER_KEYS = [
  "status",
  "listingType",
  "propertyType",
  "minPrice",
  "maxPrice",
  "district",
  "minBedrooms",
  "agentId",
] as const;

const COPY: Record<PropertiesMode, { description: string; empty: string }> = {
  agent: {
    description:
      "Your listings. Switch to all listings to see other agents' available ones.",
    empty: "Add your first listing for one of your owners.",
  },
  admin: {
    description: "Every agent's listings. Read only: agents manage their own.",
    empty: "Listings appear here once agents add them.",
  },
};

function LayoutToggle({
  value,
  onChange,
}: {
  value: Layout;
  onChange: (layout: Layout) => void;
}) {
  const options = [
    { layout: "table" as const, icon: Rows3, label: "Table" },
    { layout: "grid" as const, icon: LayoutGrid, label: "Grid" },
  ];
  return (
    <div
      className="flex rounded-lg border p-0.5"
      role="group"
      aria-label="Layout"
    >
      {options.map(({ layout, icon: Icon, label }) => (
        <Button
          key={layout}
          variant="ghost"
          aria-pressed={value === layout}
          onClick={() => onChange(layout)}
          className={cn(value === layout && "bg-muted")}
        >
          <Icon aria-hidden="true" />
          {label}
        </Button>
      ))}
    </div>
  );
}

/** Listings (docs/business/properties.md §6). */
export function PropertiesView({ mode }: { mode: PropertiesMode }) {
  const initialSearch = useInitialSearch();
  const [query, setQuery] = useState<PropertyListQuery>(() => ({
    ...INITIAL_QUERY,
    search: initialSearch,
  }));
  const [layout, setLayout] = useState<Layout>("grid");
  // Typed values (search, prices) wait until typing stops. Strings, so the
  // debounce settles (a new object each render never would).
  const search = useDebounced(query.search, TYPING_DELAY_MS);
  const minPrice = useDebounced(query.minPrice, TYPING_DELAY_MS);
  const maxPrice = useDebounced(query.maxPrice, TYPING_DELAY_MS);
  const list = usePropertyList({ ...query, search, minPrice, maxPrice });
  const canWrite = mode === "agent";

  const update = (changes: Partial<PropertyListQuery>) =>
    setQuery((current) => ({ ...current, ...changes, page: 1 }));
  const hasFilters =
    query.search.trim() !== "" ||
    FILTER_KEYS.some((key) => query[key] !== INITIAL_QUERY[key]);
  const clearFilters = () =>
    setQuery((current) => ({
      ...INITIAL_QUERY,
      listing: current.listing,
      sort: current.sort,
      order: current.order,
    }));
  const setSort = (sort: PropertyTableSort) => update(sort);

  function renderList() {
    if (list.error && !list.data) {
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    }
    if (!list.data) return <TableSkeleton label="Loading listings" />;
    if (list.data.total === 0) {
      return hasFilters ? (
        <EmptyState
          icon={SearchX}
          title="No listings match these filters"
          description="Try fewer filters, or clear them all."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Building}
          title="No listings yet"
          description={COPY[mode].empty}
          action={
            canWrite && (
              <Button render={<Link href="/properties/new" />}>
                <Plus aria-hidden="true" />
                Add listing
              </Button>
            )
          }
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {layout === "grid" ? (
          <PropertiesGrid
            properties={list.data.items}
            mode={mode}
            isFetching={list.isPlaceholderData}
          />
        ) : (
          <PropertiesTable
            properties={list.data.items}
            mode={mode}
            sort={{ sort: query.sort, order: query.order }}
            onSort={setSort}
            isFetching={list.isPlaceholderData}
          />
        )}
        <ListPagination
          page={list.data.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          onPage={(page) => setQuery((current) => ({ ...current, page }))}
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Properties</h1>
          <p className="text-sm text-muted-foreground">
            {COPY[mode].description}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LayoutToggle value={layout} onChange={setLayout} />
          {canWrite && (
            <Button render={<Link href="/properties/new" />}>
              <Plus aria-hidden="true" />
              Add listing
            </Button>
          )}
        </div>
      </div>
      <PropertiesToolbar
        mode={mode}
        search={query.search}
        onSearch={(search) => update({ search })}
        filters={query}
        onFilter={update}
      />
      {renderList()}
    </div>
  );
}
