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
import { PROPERTY_STATUS } from "@/lib/status-colors";
import { useDistricts } from "../hooks/use-properties";
import {
  LISTING_TYPE_LABELS,
  PROPERTY_TYPE_LABELS,
  type PropertiesMode,
  type PropertyListQuery,
} from "../types";

type Filters = Pick<
  PropertyListQuery,
  | "status"
  | "listingType"
  | "propertyType"
  | "minPrice"
  | "maxPrice"
  | "district"
  | "minBedrooms"
  | "listing"
  | "agentId"
>;

interface Item {
  value: string;
  label: string;
}

const withAll = (label: string, labels: Record<string, string>): Item[] => [
  { value: "ALL", label },
  ...Object.entries(labels).map(([value, text]) => ({ value, label: text })),
];

const STATUS_ITEMS = withAll(
  "All statuses",
  Object.fromEntries(
    Object.entries(PROPERTY_STATUS).map(([key, { label }]) => [key, label]),
  ),
);
const LISTING_ITEMS = withAll("Sale and rent", LISTING_TYPE_LABELS);
const TYPE_ITEMS = withAll("All types", PROPERTY_TYPE_LABELS);
const BEDROOM_ITEMS: Item[] = [
  { value: "ALL", label: "Any beds" },
  ...[1, 2, 3, 4, 5].map((beds) => ({
    value: String(beds),
    label: `${beds}+ beds`,
  })),
];
const SCOPE_ITEMS: Item[] = [
  { value: "mine", label: "My listings" },
  { value: "all", label: "All listings" },
];

function FilterSelect({
  items,
  value,
  label,
  onChange,
  className = "w-40",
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

/** Prices are typed as whole amounts: digits only. */
const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, 12);

interface PropertiesToolbarProps {
  mode: PropertiesMode;
  search: string;
  onSearch: (search: string) => void;
  filters: Filters;
  onFilter: (changes: Partial<Filters>) => void;
}

/** Search and filters above the list (design rules §5). */
export function PropertiesToolbar({
  mode,
  search,
  onSearch,
  filters,
  onFilter,
}: PropertiesToolbarProps) {
  const districts = useDistricts();
  const districtItems: Item[] = [
    { value: "ALL", label: "All districts" },
    ...(districts.data ?? []).map((district) => ({
      value: district,
      label: district,
    })),
  ];
  return (
    <div className="flex flex-wrap items-center gap-3">
      {mode === "agent" && (
        <FilterSelect
          items={SCOPE_ITEMS}
          value={filters.listing}
          label="Whose listings"
          onChange={(listing) =>
            onFilter({ listing: listing as Filters["listing"] })
          }
        />
      )}
      <div className="relative w-full sm:w-64">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Search titles"
          aria-label="Search listings"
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
        items={LISTING_ITEMS}
        value={filters.listingType}
        label="Filter by sale or rent"
        onChange={(listingType) =>
          onFilter({ listingType: listingType as Filters["listingType"] })
        }
      />
      <FilterSelect
        items={TYPE_ITEMS}
        value={filters.propertyType}
        label="Filter by property type"
        onChange={(propertyType) =>
          onFilter({ propertyType: propertyType as Filters["propertyType"] })
        }
      />
      <FilterSelect
        items={districtItems}
        value={filters.district || "ALL"}
        label="Filter by district"
        onChange={(district) =>
          onFilter({ district: district === "ALL" ? "" : district })
        }
      />
      <FilterSelect
        items={BEDROOM_ITEMS}
        value={filters.minBedrooms || "ALL"}
        label="Filter by bedrooms"
        className="w-32"
        onChange={(beds) =>
          onFilter({ minBedrooms: beds === "ALL" ? "" : beds })
        }
      />
      <div className="flex items-center gap-2">
        <Input
          inputMode="numeric"
          value={filters.minPrice}
          onChange={(event) =>
            onFilter({ minPrice: digitsOnly(event.target.value) })
          }
          placeholder="Min price"
          aria-label="Minimum price"
          className="w-28"
        />
        <span className="text-sm text-muted-foreground" aria-hidden="true">
          –
        </span>
        <Input
          inputMode="numeric"
          value={filters.maxPrice}
          onChange={(event) =>
            onFilter({ maxPrice: digitsOnly(event.target.value) })
          }
          placeholder="Max price"
          aria-label="Maximum price"
          className="w-28"
        />
      </div>
      {mode === "admin" && (
        <AgentFilter
          value={filters.agentId}
          onChange={(agentId) => onFilter({ agentId })}
        />
      )}
    </div>
  );
}
