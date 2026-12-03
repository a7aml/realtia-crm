"use client";

import { Plus, SearchX, Users } from "lucide-react";
import { useState } from "react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import { toggleSelection } from "@/components/list/selection-column";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { ReassignSelectionBar } from "@/features/reassignment/components/reassign-selection-bar";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/hooks/use-debounced";
import { useClientList } from "../hooks/use-clients";
import type { ClientListItem, ClientListQuery, ClientsMode } from "../types";
import { ClientFormSheet } from "./client-form-sheet";
import { type ClientTableSort, ClientsTable } from "./clients-table";
import { ClientsToolbar } from "./clients-toolbar";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;
const INITIAL_QUERY: ClientListQuery = {
  page: 1,
  pageSize: PAGE_SIZE,
  search: "",
  status: "ALL",
  intent: "ALL",
  leadSourceId: "",
  agentId: "ALL",
  sort: "name",
  order: "asc",
};

const COPY: Record<ClientsMode, { description: string; empty: string }> = {
  agent: {
    description: "Buyers and renters you work with.",
    empty: "Add your first client to start tracking their search.",
  },
  admin: {
    description: "Every agent's clients. Read only: agents manage their own.",
    empty: "Clients appear here once agents add them.",
  },
};

/** The clients list (docs/business/clients.md §7). */
export function ClientsView({ mode }: { mode: ClientsMode }) {
  const initialSearch = useInitialSearch();
  const [query, setQuery] = useState<ClientListQuery>(() => ({
    ...INITIAL_QUERY,
    search: initialSearch,
  }));
  const search = useDebounced(query.search, SEARCH_DELAY_MS);
  const [sheet, setSheet] = useState<{
    open: boolean;
    client?: ClientListItem;
  }>({ open: false });
  const list = useClientList({ ...query, search });
  const canWrite = mode === "agent";
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const names = new Map(
    (list.data?.items ?? []).map((client) => [
      client.id,
      `${client.firstName} ${client.lastName}`,
    ]),
  );

  const update = (changes: Partial<ClientListQuery>) =>
    setQuery((current) => ({ ...current, ...changes, page: 1 }));
  const hasFilters =
    query.search.trim() !== "" ||
    query.status !== "ALL" ||
    query.intent !== "ALL" ||
    query.leadSourceId !== "" ||
    query.agentId !== "ALL";
  const clearFilters = () =>
    setQuery((current) => ({
      ...INITIAL_QUERY,
      sort: current.sort,
      order: current.order,
    }));
  const openCreate = () => setSheet({ open: true });

  function renderList() {
    if (list.error && !list.data) {
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    }
    if (!list.data) return <TableSkeleton label="Loading clients" />;
    if (list.data.total === 0) {
      return hasFilters ? (
        <EmptyState
          icon={SearchX}
          title="No clients match these filters"
          description="Try fewer filters, or clear them all."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Users}
          title="No clients yet"
          description={COPY[mode].empty}
          action={
            canWrite && (
              <Button onClick={openCreate}>
                <Plus aria-hidden="true" />
                Add client
              </Button>
            )
          }
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <ClientsTable
          clients={list.data.items}
          mode={mode}
          sort={{ sort: query.sort, order: query.order }}
          onSort={(sort: ClientTableSort) => update(sort)}
          onEdit={(client) => setSheet({ open: true, client })}
          isFetching={list.isPlaceholderData}
          // Admins pick clients to reassign (reassignment.md §5).
          selection={
            mode === "admin"
              ? {
                  selected,
                  onSelect: (ids, checked) =>
                    setSelected((current) =>
                      toggleSelection(current, ids, checked),
                    ),
                  labelOf: (id) => names.get(id) ?? "client",
                }
              : undefined
          }
        />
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
          <h1 className="text-2xl font-semibold">Clients</h1>
          <p className="text-sm text-muted-foreground">
            {COPY[mode].description}
          </p>
        </div>
        {canWrite && (
          <Button onClick={openCreate}>
            <Plus aria-hidden="true" />
            Add client
          </Button>
        )}
      </div>
      <ClientsToolbar
        search={query.search}
        onSearch={(value) => update({ search: value })}
        filters={query}
        onFilter={update}
        showAgentFilter={mode === "admin"}
      />
      {selected.size > 0 && (
        <ReassignSelectionBar
          kind="client"
          ids={[...selected]}
          onClear={() => setSelected(new Set())}
        />
      )}
      {renderList()}
      {canWrite && (
        <ClientFormSheet
          open={sheet.open}
          client={sheet.client}
          onOpenChange={(open) => setSheet((current) => ({ ...current, open }))}
        />
      )}
    </div>
  );
}
