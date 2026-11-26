"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import { CLIENT_STATUS } from "@/lib/status-colors";
import { useLeadSources } from "../hooks/use-clients";
import { INTENT_LABELS, type ClientListQuery } from "../types";

type Filters = Pick<
  ClientListQuery,
  "status" | "intent" | "leadSourceId" | "agentId"
>;

interface Item {
  value: string;
  label: string;
}

const STATUS_ITEMS: Item[] = [
  { value: "ALL", label: "All statuses" },
  ...Object.entries(CLIENT_STATUS).map(([value, { label }]) => ({
    value,
    label,
  })),
];
const INTENT_ITEMS: Item[] = [
  { value: "ALL", label: "Buying and renting" },
  ...Object.entries(INTENT_LABELS).map(([value, label]) => ({ value, label })),
];

export function FilterSelect({
  items,
  value,
  label,
  onChange,
  className = "w-44",
}: {
  items: Item[];
  value: string;
  label: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => onChange(String(next))}
    >
      <SelectTrigger aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Admins only: the agents list is an admin API. */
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
      value={value}
      label="Filter by agent"
      className="w-48"
      onChange={onChange}
    />
  );
}

interface ClientsToolbarProps {
  search: string;
  onSearch: (search: string) => void;
  filters: Filters;
  onFilter: (changes: Partial<Filters>) => void;
  showAgentFilter: boolean;
}

/** Search and filters, in one row above the table (design rules §5). */
export function ClientsToolbar({
  search,
  onSearch,
  filters,
  onFilter,
  showAgentFilter,
}: ClientsToolbarProps) {
  // Filters list every source, including retired ones on older clients.
  const sources = useLeadSources();
  const sourceItems: Item[] = [
    { value: "ALL", label: "All sources" },
    ...(sources.data ?? []).map((source) => ({
      value: source.id,
      label: source.name,
    })),
  ];
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full sm:w-72">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Name, email or phone"
          aria-label="Search clients"
          className="pl-9"
        />
      </div>
      <FilterSelect
        items={STATUS_ITEMS}
        value={filters.status}
        label="Filter by status"
        onChange={(status) => onFilter({ status: status as Filters["status"] })}
      />
      <FilterSelect
        items={INTENT_ITEMS}
        value={filters.intent}
        label="Filter by intent"
        onChange={(intent) => onFilter({ intent: intent as Filters["intent"] })}
      />
      <FilterSelect
        items={sourceItems}
        value={filters.leadSourceId || "ALL"}
        label="Filter by lead source"
        onChange={(id) => onFilter({ leadSourceId: id === "ALL" ? "" : id })}
      />
      {showAgentFilter && (
        <AgentFilter
          value={filters.agentId}
          onChange={(agentId) => onFilter({ agentId })}
        />
      )}
    </div>
  );
}
