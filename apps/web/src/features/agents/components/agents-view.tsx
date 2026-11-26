"use client";

import type { VisibilityState } from "@tanstack/react-table";
import { Columns3, Plus, SearchX, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCount } from "@/lib/format";
import { useAgentList } from "../hooks/use-agents";
import type { AgentListItem, AgentListQuery } from "../types";
import { AgentFormSheet } from "./agent-form-sheet";
import { AgentsTable, COLUMN_LABELS, type TableSort } from "./agents-table";
import { AgentsToolbar, STATUS_LABELS } from "./agents-toolbar";
import { TemporaryPasswordDialog } from "./temporary-password-dialog";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;
const INITIAL_QUERY: AgentListQuery = {
  page: 1,
  pageSize: PAGE_SIZE,
  search: "",
  status: "ALL",
  sort: "name",
  order: "asc",
};

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function TableSkeleton() {
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border bg-card p-4"
      aria-busy="true"
      aria-label="Loading agents"
    >
      {Array.from({ length: 6 }, (_, row) => (
        <Skeleton key={row} className="h-10 w-full" />
      ))}
    </div>
  );
}

function ColumnsMenu({
  visibility,
  onChange,
}: {
  visibility: VisibilityState;
  onChange: (next: VisibilityState) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        <Columns3 aria-hidden="true" />
        Columns
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {Object.entries(COLUMN_LABELS).map(([id, label]) => (
          <DropdownMenuCheckboxItem
            key={id}
            checked={visibility[id] !== false}
            onCheckedChange={(checked) =>
              onChange({ ...visibility, [id]: checked })
            }
          >
            {label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <span className="tabular-nums">
        Showing {formatCount(first)}–{formatCount(last)} of {formatCount(total)}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          disabled={last >= total}
          onClick={() => onPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

/** Agents management list (docs/business/admin.md §3.3). */
export function AgentsView() {
  const [query, setQuery] = useState<AgentListQuery>(INITIAL_QUERY);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput, SEARCH_DELAY_MS);
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const [sheet, setSheet] = useState<{ open: boolean; agent?: AgentListItem }>({
    open: false,
  });
  const [created, setCreated] = useState<{
    name: string;
    password: string;
  } | null>(null);
  // The page belongs to the search it was chosen for; a new search
  // starts again from page 1.
  const page = query.search === search ? query.page : 1;
  const effectiveQuery = { ...query, search, page };
  const list = useAgentList(effectiveQuery);

  const hasFilters = search.trim() !== "" || query.status !== "ALL";
  const clearFilters = () => {
    setSearchInput("");
    setQuery((current) => ({ ...current, status: "ALL", page: 1 }));
  };
  const openCreate = () => setSheet({ open: true });
  const setSort = (sort: TableSort) =>
    setQuery((current) => ({ ...current, ...sort, page: 1 }));

  function renderList() {
    if (list.error && !list.data) {
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    }
    if (!list.data) return <TableSkeleton />;
    if (list.data.total === 0 && !hasFilters) {
      return (
        <EmptyState
          icon={Users}
          title="No agents yet"
          description="Add your first agent to give them access to Realtia."
          action={
            <Button onClick={openCreate}>
              <Plus aria-hidden="true" />
              New agent
            </Button>
          }
        />
      );
    }
    if (list.data.total === 0) {
      const filters = [
        search.trim() && `matching "${search.trim()}"`,
        query.status !== "ALL" &&
          `with status ${STATUS_LABELS[query.status].toLowerCase()}`,
      ].filter(Boolean);
      return (
        <EmptyState
          icon={SearchX}
          title="No agents match these filters"
          description={`No agents ${filters.join(" and ")}.`}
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
        <AgentsTable
          agents={list.data.items}
          sort={{ sort: query.sort, order: query.order }}
          onSort={setSort}
          onEdit={(agent) => setSheet({ open: true, agent })}
          columnVisibility={visibility}
          isFetching={list.isPlaceholderData}
        />
        <Pagination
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
          <h1 className="text-2xl font-semibold">Agents</h1>
          <p className="text-sm text-muted-foreground">
            Create agent accounts, manage access and see how each agent is
            doing.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus aria-hidden="true" />
          New agent
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <AgentsToolbar
          search={searchInput}
          onSearch={setSearchInput}
          status={query.status}
          onStatus={(status) =>
            setQuery((current) => ({ ...current, status, page: 1 }))
          }
          sort={{ sort: query.sort, order: query.order }}
          onSort={setSort}
        />
        <div className="ml-auto">
          <ColumnsMenu visibility={visibility} onChange={setVisibility} />
        </div>
      </div>
      {renderList()}
      <AgentFormSheet
        open={sheet.open}
        agent={sheet.agent}
        onOpenChange={(open) => setSheet((current) => ({ ...current, open }))}
        onCreated={(name, password) => setCreated({ name, password })}
      />
      <TemporaryPasswordDialog
        password={created?.password ?? null}
        agentName={created?.name ?? ""}
        onClose={() => setCreated(null)}
      />
    </div>
  );
}
