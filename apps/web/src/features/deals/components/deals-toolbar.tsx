"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { DEAL_STAGE } from "@/lib/status-colors";
import { useDealOptions } from "../hooks/use-deal-options";
import {
  DEAL_TYPE_LABELS,
  type DealFilters,
  type DealListQuery,
  type DealsMode,
} from "../types";

const TYPE_ITEMS = [
  { value: "ALL", label: "Sales and rentals" },
  ...Object.entries(DEAL_TYPE_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];
const STAGE_ITEMS = [
  { value: "ALL", label: "All stages" },
  ...Object.entries(DEAL_STAGE).map(([value, { label }]) => ({
    value,
    label,
  })),
];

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

interface DealsToolbarProps {
  mode: DealsMode;
  filters: DealFilters;
  onFilter: (changes: Partial<DealFilters>) => void;
  /** The list also filters by stage; the board shows every stage. */
  stage?: DealListQuery["stage"];
  onStage?: (stage: DealListQuery["stage"]) => void;
}

/** Search and filters, in rows above the board or list (design rules §5). */
export function DealsToolbar({
  mode,
  filters,
  onFilter,
  stage,
  onStage,
}: DealsToolbarProps) {
  const options = useDealOptions();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={filters.search}
            onChange={(event) => onFilter({ search: event.target.value })}
            placeholder="Client or listing"
            aria-label="Search deals"
            className="pl-9"
          />
        </div>
        {stage !== undefined && onStage && (
          <FilterSelect
            items={STAGE_ITEMS}
            value={stage}
            label="Filter by stage"
            className="w-40"
            onChange={(value) => onStage(value as DealListQuery["stage"])}
          />
        )}
        <FilterSelect
          items={TYPE_ITEMS}
          value={filters.dealType}
          label="Filter by type"
          className="w-44"
          onChange={(value) =>
            onFilter({ dealType: value as DealFilters["dealType"] })
          }
        />
        <FilterSelect
          items={[
            { value: "ALL", label: "All listings" },
            ...options.properties,
          ]}
          value={filters.propertyId || "ALL"}
          label="Filter by listing"
          className="w-56"
          onChange={(id) => onFilter({ propertyId: id === "ALL" ? "" : id })}
        />
        <FilterSelect
          items={[{ value: "ALL", label: "All clients" }, ...options.clients]}
          value={filters.clientId || "ALL"}
          label="Filter by client"
          className="w-48"
          onChange={(id) => onFilter({ clientId: id === "ALL" ? "" : id })}
        />
        {mode === "admin" && (
          <AgentFilter
            value={filters.agentId}
            onChange={(agentId) => onFilter({ agentId })}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          inputMode="decimal"
          value={filters.minValue}
          onChange={(event) => onFilter({ minValue: event.target.value })}
          placeholder="Min value"
          aria-label="Minimum value"
          className="w-36"
        />
        <Input
          inputMode="decimal"
          value={filters.maxValue}
          onChange={(event) => onFilter({ maxValue: event.target.value })}
          placeholder="Max value"
          aria-label="Maximum value"
          className="w-36"
        />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Created from
          <Input
            type="date"
            value={filters.from}
            onChange={(event) => onFilter({ from: event.target.value })}
            className="w-40"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          to
          <Input
            type="date"
            value={filters.to}
            onChange={(event) => onFilter({ to: event.target.value })}
            className="w-40"
          />
        </label>
      </div>
    </div>
  );
}
