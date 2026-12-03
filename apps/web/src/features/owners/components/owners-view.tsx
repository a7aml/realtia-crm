"use client";

import { KeyRound, Plus, SearchX } from "lucide-react";
import { useState } from "react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import { toggleSelection } from "@/components/list/selection-column";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { ReassignSelectionBar } from "@/features/reassignment/components/reassign-selection-bar";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/hooks/use-debounced";
import { useOwnerList } from "../hooks/use-owners";
import type { OwnerListItem, OwnerListQuery, OwnersMode } from "../types";
import { OwnerFormSheet } from "./owner-form-sheet";
import { type OwnerTableSort, OwnersTable } from "./owners-table";
import { OwnersToolbar, TYPE_FILTER_LABELS } from "./owners-toolbar";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;
const INITIAL_QUERY: OwnerListQuery = {
  page: 1,
  pageSize: PAGE_SIZE,
  search: "",
  type: "ALL",
  agentId: "ALL",
  sort: "name",
  order: "asc",
};

const COPY: Record<OwnersMode, { description: string; empty: string }> = {
  agent: {
    description: "Landlords and sellers whose properties you list.",
    empty: "Add an owner before you list their property.",
  },
  admin: {
    description: "Every agent's owners. Read only: agents manage their own.",
    empty: "Owners appear here once agents add them.",
  },
};

/** The owners list (docs/business/owners.md §5). */
export function OwnersView({ mode }: { mode: OwnersMode }) {
  const initialSearch = useInitialSearch();
  const [query, setQuery] = useState<OwnerListQuery>(() => ({
    ...INITIAL_QUERY,
    search: initialSearch,
  }));
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput, SEARCH_DELAY_MS);
  const [sheet, setSheet] = useState<{ open: boolean; owner?: OwnerListItem }>({
    open: false,
  });
  // The page belongs to the search it was chosen for; a new search
  // starts again from page 1.
  const page = query.search === search ? query.page : 1;
  const list = useOwnerList({ ...query, search, page });
  const canWrite = mode === "agent";
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const names = new Map(
    (list.data?.items ?? []).map((owner) => [
      owner.id,
      `${owner.firstName} ${owner.lastName}`,
    ]),
  );

  const hasFilters =
    search.trim() !== "" || query.type !== "ALL" || query.agentId !== "ALL";
  const clearFilters = () => {
    setSearchInput("");
    setQuery((current) => ({
      ...current,
      type: "ALL",
      agentId: "ALL",
      page: 1,
    }));
  };
  const openCreate = () => setSheet({ open: true });
  const setSort = (sort: OwnerTableSort) =>
    setQuery((current) => ({ ...current, ...sort, page: 1 }));

  function renderList() {
    if (list.error && !list.data) {
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    }
    if (!list.data) return <TableSkeleton label="Loading owners" />;
    if (list.data.total === 0 && !hasFilters) {
      return (
        <EmptyState
          icon={KeyRound}
          title="No owners yet"
          description={COPY[mode].empty}
          action={
            canWrite && (
              <Button onClick={openCreate}>
                <Plus aria-hidden="true" />
                Add owner
              </Button>
            )
          }
        />
      );
    }
    if (list.data.total === 0) {
      const filters = [
        search.trim() && `matching "${search.trim()}"`,
        query.type !== "ALL" &&
          `of type ${TYPE_FILTER_LABELS[query.type].toLowerCase()}`,
        query.agentId !== "ALL" && "for this agent",
      ].filter(Boolean);
      return (
        <EmptyState
          icon={SearchX}
          title="No owners match these filters"
          description={`No owners ${filters.join(" and ")}.`}
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <OwnersTable
          owners={list.data.items}
          mode={mode}
          sort={{ sort: query.sort, order: query.order }}
          onSort={setSort}
          onEdit={(owner) => setSheet({ open: true, owner })}
          isFetching={list.isPlaceholderData}
          // Admins pick owners to reassign (reassignment.md §5).
          selection={
            mode === "admin"
              ? {
                  selected,
                  onSelect: (ids, checked) =>
                    setSelected((current) =>
                      toggleSelection(current, ids, checked),
                    ),
                  labelOf: (id) => names.get(id) ?? "owner",
                }
              : undefined
          }
        />
        <ListPagination
          page={list.data.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          onPage={(next) =>
            setQuery((current) => ({ ...current, search, page: next }))
          }
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Owners</h1>
          <p className="text-sm text-muted-foreground">
            {COPY[mode].description}
          </p>
        </div>
        {canWrite && (
          <Button onClick={openCreate}>
            <Plus aria-hidden="true" />
            Add owner
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <OwnersToolbar
          search={searchInput}
          onSearch={setSearchInput}
          type={query.type}
          onType={(type) =>
            setQuery((current) => ({ ...current, type, page: 1 }))
          }
          agentFilter={
            mode === "admin"
              ? {
                  value: query.agentId,
                  onChange: (agentId) =>
                    setQuery((current) => ({ ...current, agentId, page: 1 })),
                }
              : undefined
          }
        />
      </div>
      {selected.size > 0 && (
        <ReassignSelectionBar
          kind="owner"
          ids={[...selected]}
          onClear={() => setSelected(new Set())}
        />
      )}
      {renderList()}
      {canWrite && (
        <OwnerFormSheet
          open={sheet.open}
          owner={sheet.owner}
          onOpenChange={(open) => setSheet((current) => ({ ...current, open }))}
        />
      )}
    </div>
  );
}
