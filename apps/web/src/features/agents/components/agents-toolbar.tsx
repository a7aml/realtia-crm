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
import type { AgentListQuery } from "../types";
import type { TableSort } from "./agents-table";

type StatusFilter = AgentListQuery["status"];

export const STATUS_LABELS: Record<StatusFilter, string> = {
  ALL: "All statuses",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
};

const STATUS_ITEMS = (Object.keys(STATUS_LABELS) as StatusFilter[]).map(
  (value) => ({ value, label: STATUS_LABELS[value] }),
);

const SORT_ITEMS = [
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "name:desc", label: "Name (Z–A)" },
  { value: "createdAt:desc", label: "Newest first" },
  { value: "createdAt:asc", label: "Oldest first" },
  { value: "wonValue:desc", label: "Won this month" },
];

interface AgentsToolbarProps {
  search: string;
  onSearch: (search: string) => void;
  status: StatusFilter;
  onStatus: (status: StatusFilter) => void;
  sort: TableSort;
  onSort: (sort: TableSort) => void;
}

/** Search and filters, in one row above the table (design rules §5). */
export function AgentsToolbar({
  search,
  onSearch,
  status,
  onStatus,
  sort,
  onSort,
}: AgentsToolbarProps) {
  const sortValue = `${sort.sort}:${sort.order}`;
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
          aria-label="Search agents"
          className="pl-9"
        />
      </div>
      <Select
        items={STATUS_ITEMS}
        value={status}
        onValueChange={(next) => onStatus(next as StatusFilter)}
      >
        <SelectTrigger aria-label="Filter by status" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        items={SORT_ITEMS}
        value={
          SORT_ITEMS.some((item) => item.value === sortValue) ? sortValue : null
        }
        onValueChange={(next) => {
          const [column, order] = String(next).split(":");
          onSort({ sort: column, order } as TableSort);
        }}
      >
        <SelectTrigger aria-label="Sort agents" className="w-44">
          <SelectValue placeholder="Sort" />
        </SelectTrigger>
        <SelectContent>
          {SORT_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
