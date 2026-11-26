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
import {
  OWNER_TYPE_LABELS,
  type OwnerListQuery,
  type OwnerType,
} from "../types";

type TypeFilter = OwnerListQuery["type"];

export const TYPE_FILTER_LABELS: Record<TypeFilter, string> = {
  ALL: "All types",
  ...OWNER_TYPE_LABELS,
};

const TYPE_ITEMS = (Object.keys(TYPE_FILTER_LABELS) as TypeFilter[]).map(
  (value) => ({ value, label: TYPE_FILTER_LABELS[value] }),
);

function AgentFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (agentId: string) => void;
}) {
  const agents = useAgentOptions();
  const items = [{ value: "ALL", label: "All agents" }, ...(agents.data ?? [])];
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => onChange(String(next))}
    >
      <SelectTrigger aria-label="Filter by agent" className="w-48">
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

interface OwnersToolbarProps {
  search: string;
  onSearch: (search: string) => void;
  type: TypeFilter;
  onType: (type: TypeFilter) => void;
  /** Shown to admins only: an agent's own list is already theirs. */
  agentFilter?: { value: string; onChange: (agentId: string) => void };
}

/** Search and filters, in one row above the table (design rules §5). */
export function OwnersToolbar({
  search,
  onSearch,
  type,
  onType,
  agentFilter,
}: OwnersToolbarProps) {
  return (
    <>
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
          aria-label="Search owners"
          className="pl-9"
        />
      </div>
      <Select
        items={TYPE_ITEMS}
        value={type}
        onValueChange={(next) => onType(next as OwnerType | "ALL")}
      >
        <SelectTrigger aria-label="Filter by type" className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TYPE_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {agentFilter && (
        <AgentFilter
          value={agentFilter.value}
          onChange={agentFilter.onChange}
        />
      )}
    </>
  );
}
