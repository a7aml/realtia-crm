"use client";

import { Swap } from "@/components/motion/reveal";
import { Handshake, KanbanSquare, List, Plus, SearchX } from "lucide-react";
import { useState } from "react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { useDebounced } from "@/hooks/use-debounced";
import { useDealBoard, useDealList } from "../hooks/use-deals";
import type { DealFilters, DealListQuery, DealsMode, DealView } from "../types";
import { DealBoard } from "./deal-board";
import { DealFormSheet } from "./deal-form-sheet";
import { DealStageDialogs, type StageAction } from "./deal-stage-dialogs";
import { DealsTable } from "./deals-table";
import { DealsToolbar } from "./deals-toolbar";

const PAGE_SIZE = 20;
const TYPING_DELAY_MS = 300;
const INITIAL_FILTERS: DealFilters = {
  view: "mine",
  search: "",
  dealType: "ALL",
  propertyId: "",
  clientId: "",
  minValue: "",
  maxValue: "",
  from: "",
  to: "",
  agentId: "",
};

type Layout = "board" | "list";

const VIEW_ITEMS: { value: DealView; label: string }[] = [
  { value: "mine", label: "My deals" },
  { value: "listings", label: "On my listings" },
];

const COPY: Record<DealsMode, { description: string; empty: string }> = {
  agent: {
    description: "Your pipeline, from first contact to a signed contract.",
    empty: "Create a deal when a client is serious about a listing.",
  },
  admin: {
    description: "Every agent's deals. Read only: agents manage their own.",
    empty: "Deals appear here once agents create them.",
  },
};

function hasFilters(filters: DealFilters, stage: DealListQuery["stage"]) {
  return (
    filters.search.trim() !== "" ||
    filters.dealType !== "ALL" ||
    filters.propertyId !== "" ||
    filters.clientId !== "" ||
    filters.minValue.trim() !== "" ||
    filters.maxValue.trim() !== "" ||
    filters.from !== "" ||
    filters.to !== "" ||
    filters.agentId !== "" ||
    stage !== "ALL"
  );
}

function LayoutToggle({
  layout,
  onChange,
}: {
  layout: Layout;
  onChange: (layout: Layout) => void;
}) {
  return (
    <div role="group" aria-label="Layout" className="flex gap-1">
      <Button
        variant={layout === "board" ? "secondary" : "ghost"}
        aria-pressed={layout === "board"}
        onClick={() => onChange("board")}
      >
        <KanbanSquare aria-hidden="true" />
        Board
      </Button>
      <Button
        variant={layout === "list" ? "secondary" : "ghost"}
        aria-pressed={layout === "list"}
        onClick={() => onChange("list")}
      >
        <List aria-hidden="true" />
        List
      </Button>
    </div>
  );
}

/** The pipeline: board and list (docs/business/deals.md §5). */
export function DealsView({ mode }: { mode: DealsMode }) {
  const [layout, setLayout] = useState<Layout>("board");
  const initialSearch = useInitialSearch();
  const [filters, setFilters] = useState<DealFilters>(() => ({
    ...INITIAL_FILTERS,
    search: initialSearch,
  }));
  const [stage, setStage] = useState<DealListQuery["stage"]>("ALL");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<StageAction | null>(null);
  // Typed fields wait for a pause before asking the API.
  const search = useDebounced(filters.search, TYPING_DELAY_MS);
  const minValue = useDebounced(filters.minValue, TYPING_DELAY_MS);
  const maxValue = useDebounced(filters.maxValue, TYPING_DELAY_MS);
  const applied = { ...filters, search, minValue, maxValue };
  const board = useDealBoard(applied);
  const list = useDealList(
    { ...applied, stage, page, pageSize: PAGE_SIZE },
    layout === "list",
  );
  const isAgent = mode === "agent";
  const canCreate = isAgent && filters.view === "mine";
  // Names the agent on cards when the deals are not the viewer's own.
  const showAgent = mode === "admin" || filters.view === "listings";

  const update = (changes: Partial<DealFilters>) => {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(1);
  };
  const clear = () => {
    setFilters((current) => ({ ...INITIAL_FILTERS, view: current.view }));
    setStage("ALL");
    setPage(1);
  };
  const filtered = hasFilters(filters, layout === "list" ? stage : "ALL");

  function empty() {
    return filtered ? (
      <EmptyState
        icon={SearchX}
        title="No deals match these filters"
        description="Try fewer filters, or clear them all."
        action={
          <Button variant="outline" onClick={clear}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={Handshake}
        title={
          filters.view === "listings"
            ? "No other agents' deals on your listings"
            : "No deals yet"
        }
        description={filters.view === "listings" ? undefined : COPY[mode].empty}
        action={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              New deal
            </Button>
          )
        }
      />
    );
  }

  function renderBoard() {
    if (board.error && !board.data) {
      return (
        <SectionError
          error={board.error}
          onRetry={() => void board.refetch()}
        />
      );
    }
    if (!board.data) {
      return (
        <div
          className="flex gap-3 overflow-hidden"
          aria-busy="true"
          aria-label="Loading deals"
        >
          {[0, 1, 2, 3, 4].map((lane) => (
            <Skeleton key={lane} className="h-72 w-64 shrink-0 xl:flex-1" />
          ))}
        </div>
      );
    }
    if (board.data.columns.every((column) => column.count === 0)) {
      return empty();
    }
    return (
      <DealBoard
        columns={board.data.columns}
        mode={mode}
        showAgent={showAgent}
        onAction={setAction}
        onShowStage={(next) => {
          setStage(next);
          setPage(1);
          setLayout("list");
        }}
      />
    );
  }

  function renderList() {
    if (list.error && !list.data) {
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    }
    if (!list.data) return <TableSkeleton label="Loading deals" />;
    if (list.data.total === 0) return empty();
    return (
      <div className="flex flex-col gap-4">
        <DealsTable
          deals={list.data.items}
          mode={mode}
          showAgent={showAgent}
          isFetching={list.isPlaceholderData}
          onAction={setAction}
        />
        <ListPagination
          page={list.data.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          onPage={setPage}
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Deals</h1>
          <p className="text-sm text-muted-foreground">
            {COPY[mode].description}
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            New deal
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LayoutToggle layout={layout} onChange={setLayout} />
        {isAgent && (
          <FilterSelect
            items={VIEW_ITEMS}
            value={filters.view}
            label="Whose deals"
            onChange={(view) => update({ view: view as DealView })}
          />
        )}
      </div>
      <DealsToolbar
        mode={mode}
        filters={filters}
        onFilter={update}
        {...(layout === "list"
          ? {
              stage,
              onStage: (next: DealListQuery["stage"]) => {
                setStage(next);
                setPage(1);
              },
            }
          : {})}
      />
      <Swap stateKey={layout}>
        {layout === "board" ? renderBoard() : renderList()}
      </Swap>
      {canCreate && (
        <DealFormSheet open={creating} onOpenChange={setCreating} />
      )}
      <DealStageDialogs action={action} onClose={() => setAction(null)} />
    </div>
  );
}
