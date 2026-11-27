"use client";

import { Coins, SearchX } from "lucide-react";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import type { TableSort } from "@/components/list/sort-header";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { formatCount, formatMoney } from "@/lib/format";
import { COMMISSION_STATUS } from "@/lib/status-colors";
import {
  useCommissionList,
  useCommissionTotals,
} from "../hooks/use-commissions";
import {
  BASIS_LABELS,
  type CommissionFilters,
  type CommissionListQuery,
  type CommissionPeriod,
  type CommissionSort,
  type CommissionsMode,
  type CommissionTotals,
  PERIOD_LABELS,
} from "../types";
import { BulkActions } from "./bulk-actions";
import { CommissionDetailSheet } from "./commission-detail-sheet";
import { CommissionsTable } from "./commissions-table";

const PAGE_SIZE = 20;
const INITIAL_FILTERS: CommissionFilters = {
  period: "all",
  from: "",
  to: "",
  basis: "ALL",
  agentId: "",
};

const PERIOD_ITEMS = Object.entries(PERIOD_LABELS).map(([value, label]) => ({
  value,
  label,
}));
const STATUS_ITEMS = [
  { value: "ALL", label: "All statuses" },
  ...Object.entries(COMMISSION_STATUS).map(([value, { label }]) => ({
    value,
    label,
  })),
];
const BASIS_ITEMS = [
  { value: "ALL", label: "Sales and rentals" },
  ...Object.entries(BASIS_LABELS).map(([value, label]) => ({ value, label })),
];

const COPY: Record<CommissionsMode, { description: string; empty: string }> = {
  admin: {
    description:
      "Every agent's commissions. Approve, pay, adjust or cancel them here.",
    empty: "Commissions appear here when agents win deals.",
  },
  agent: {
    description: "What you earned on won deals. Read only.",
    empty: "Your commissions appear here when you win deals.",
  },
};

function TotalTile({
  label,
  total,
}: {
  label: string;
  total: CommissionTotals["pending"] | undefined;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      {total ? (
        <>
          <span className="text-2xl font-semibold tabular-nums">
            {formatMoney(total.amount)}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatCount(total.count)}{" "}
            {total.count === 1 ? "commission" : "commissions"}
          </span>
        </>
      ) : (
        <Skeleton className="h-12 w-32" />
      )}
    </div>
  );
}

function AgentFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (agentId: string) => void;
}) {
  const agents = useAgentOptions();
  return (
    <FilterSelect
      items={[{ value: "ALL", label: "All agents" }, ...(agents.data ?? [])]}
      value={value || "ALL"}
      label="Filter by agent"
      className="w-48"
      onChange={(id) => onChange(id === "ALL" ? "" : id)}
    />
  );
}

/** Commissions (docs/business/commissions.md §5), for admins and agents. */
export function CommissionsView({ mode }: { mode: CommissionsMode }) {
  const [filters, setFilters] = useState<CommissionFilters>(INITIAL_FILTERS);
  const [status, setStatus] = useState<CommissionListQuery["status"]>("ALL");
  const [sort, setSort] = useState<TableSort<CommissionSort>>({
    sort: "wonAt",
    order: "desc",
  });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  // A custom range is only sent once both dates are chosen.
  const ready =
    filters.period !== "custom" || (filters.from !== "" && filters.to !== "");
  const applied = ready ? filters : { ...filters, period: "all" as const };
  const totals = useCommissionTotals(applied);
  const list = useCommissionList({
    ...applied,
    status,
    ...sort,
    page,
    pageSize: PAGE_SIZE,
  });
  const isAdmin = mode === "admin";

  const update = (changes: Partial<CommissionFilters>) => {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(1);
  };
  const filtered =
    filters.period !== "all" ||
    filters.basis !== "ALL" ||
    filters.agentId !== "" ||
    status !== "ALL";
  const clear = () => {
    setFilters(INITIAL_FILTERS);
    setStatus("ALL");
    setPage(1);
  };
  const select = (ids: string[], checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  function renderTable() {
    if (list.error && !list.data) {
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    }
    if (!list.data) return <TableSkeleton label="Loading commissions" />;
    if (list.data.total === 0) {
      return filtered ? (
        <EmptyState
          icon={SearchX}
          title="No commissions match these filters"
          description="Try fewer filters, or clear them all."
          action={
            <Button variant="outline" onClick={clear}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Coins}
          title="No commissions yet"
          description={COPY[mode].empty}
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <CommissionsTable
          commissions={list.data.items}
          mode={mode}
          sort={sort}
          onSort={(next) => {
            setSort(next);
            setPage(1);
          }}
          selected={selected}
          onSelect={select}
          onOpen={setOpenId}
          isFetching={list.isPlaceholderData}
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
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Commissions</h1>
        <p className="text-sm text-muted-foreground">
          {COPY[mode].description}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect
          items={PERIOD_ITEMS}
          value={filters.period}
          label="Won in"
          className="w-40"
          onChange={(period) => update({ period: period as CommissionPeriod })}
        />
        {filters.period === "custom" && (
          <>
            <Input
              type="date"
              aria-label="Won from"
              value={filters.from}
              onChange={(event) => update({ from: event.target.value })}
              className="w-40"
            />
            <Input
              type="date"
              aria-label="Won until"
              value={filters.to}
              onChange={(event) => update({ to: event.target.value })}
              className="w-40"
            />
          </>
        )}
        <FilterSelect
          items={STATUS_ITEMS}
          value={status}
          label="Filter by status"
          className="w-40"
          onChange={(value) => {
            setStatus(value as CommissionListQuery["status"]);
            setPage(1);
          }}
        />
        <FilterSelect
          items={BASIS_ITEMS}
          value={filters.basis}
          label="Filter by type"
          onChange={(basis) =>
            update({ basis: basis as CommissionFilters["basis"] })
          }
        />
        {isAdmin && (
          <AgentFilter
            value={filters.agentId}
            onChange={(agentId) => update({ agentId })}
          />
        )}
      </div>
      {totals.error && !totals.data ? (
        <SectionError
          error={totals.error}
          onRetry={() => void totals.refetch()}
        />
      ) : (
        <div
          className="grid gap-4 sm:grid-cols-3"
          aria-label="Totals for the chosen period"
        >
          <TotalTile label="Pending" total={totals.data?.pending} />
          <TotalTile label="Approved" total={totals.data?.approved} />
          <TotalTile label="Paid" total={totals.data?.paid} />
        </div>
      )}
      {isAdmin && selected.size > 0 && (
        <BulkActions
          ids={[...selected]}
          onDone={() => setSelected(new Set())}
        />
      )}
      {renderTable()}
      <CommissionDetailSheet
        id={openId}
        mode={mode}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}
