"use client";

import { Reveal } from "@/components/motion/reveal";
import { Building, SearchX } from "lucide-react";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { PROPERTY_TYPE_LABELS } from "@/features/properties/types";
import { useDebounced } from "@/hooks/use-debounced";
import { useDistricts, useListings } from "../api";
import type { ListingQuery } from "../types";
import { ListingCard } from "./listing-card";

const INITIAL: ListingQuery = {
  page: 1,
  listingType: "ALL",
  propertyType: "ALL",
  minPrice: "",
  maxPrice: "",
  minBedrooms: "",
  district: "",
  sort: "newest",
};

const TYPE_ITEMS = [
  { value: "ALL", label: "Buy or rent" },
  { value: "SALE", label: "For sale" },
  { value: "RENT", label: "For rent" },
];
const PROPERTY_ITEMS = [
  { value: "ALL", label: "Any type" },
  ...Object.entries(PROPERTY_TYPE_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];
const BEDROOM_ITEMS = [
  { value: "ALL", label: "Any bedrooms" },
  ...[1, 2, 3, 4, 5].map((count) => ({
    value: String(count),
    label: `${count}+ bedrooms`,
  })),
];
const SORT_ITEMS = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

const digits = (value: string) => value.replace(/[^\d]/g, "");

/** Public listings (client-portal.md §2): browse, filter, sort. */
export function ListingsView() {
  const [query, setQuery] = useState<ListingQuery>(INITIAL);
  // Typed amounts settle before they search.
  const minPrice = useDebounced(query.minPrice, 400);
  const maxPrice = useDebounced(query.maxPrice, 400);
  const list = useListings({ ...query, minPrice, maxPrice });
  const districts = useDistricts();
  const update = (changes: Partial<ListingQuery>) =>
    setQuery((current) => ({ ...current, ...changes, page: 1 }));
  const hasFilters =
    JSON.stringify({ ...query, page: 1, sort: "newest" }) !==
    JSON.stringify(INITIAL);

  let body: React.ReactNode;
  if (list.error && !list.data) {
    body = (
      <SectionError error={list.error} onRetry={() => void list.refetch()} />
    );
  } else if (!list.data) {
    body = (
      <div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-busy="true"
        aria-label="Loading listings"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="aspect-[4/5] w-full" />
        ))}
      </div>
    );
  } else if (list.data.total === 0) {
    body = hasFilters ? (
      <EmptyState
        icon={SearchX}
        title="No listings match"
        description="Try fewer filters, or clear them all."
        action={
          <Button variant="outline" onClick={() => setQuery(INITIAL)}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={Building}
        title="No listings right now"
        description="New homes appear here as soon as they are listed."
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-6">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.items.map((listing, index) => (
            <li key={listing.id}>
              <Reveal index={index} className="grid h-full">
                <ListingCard listing={listing} />
              </Reveal>
            </li>
          ))}
        </ul>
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Homes for sale and rent</h1>
        <p className="text-sm text-muted-foreground">
          Every listing is checked by one of our agents.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect
          items={TYPE_ITEMS}
          value={query.listingType}
          label="Buy or rent"
          className="w-36"
          onChange={(value) =>
            update({ listingType: value as ListingQuery["listingType"] })
          }
        />
        <FilterSelect
          items={PROPERTY_ITEMS}
          value={query.propertyType}
          label="Property type"
          className="w-40"
          onChange={(value) =>
            update({ propertyType: value as ListingQuery["propertyType"] })
          }
        />
        <FilterSelect
          items={BEDROOM_ITEMS}
          value={query.minBedrooms || "ALL"}
          label="Bedrooms"
          className="w-40"
          onChange={(value) =>
            update({ minBedrooms: value === "ALL" ? "" : value })
          }
        />
        <FilterSelect
          items={[
            { value: "ALL", label: "Any area" },
            ...(districts.data ?? []).map((district) => ({
              value: district,
              label: district,
            })),
          ]}
          value={query.district || "ALL"}
          label="Area"
          className="w-44"
          onChange={(value) =>
            update({ district: value === "ALL" ? "" : value })
          }
        />
        <Input
          inputMode="numeric"
          value={query.minPrice}
          onChange={(event) => update({ minPrice: digits(event.target.value) })}
          placeholder="Min price"
          aria-label="Minimum price (S$)"
          className="w-32"
        />
        <Input
          inputMode="numeric"
          value={query.maxPrice}
          onChange={(event) => update({ maxPrice: digits(event.target.value) })}
          placeholder="Max price"
          aria-label="Maximum price (S$)"
          className="w-32"
        />
        <FilterSelect
          items={SORT_ITEMS}
          value={query.sort}
          label="Sort"
          className="w-48"
          onChange={(value) =>
            setQuery((current) => ({
              ...current,
              sort: value as ListingQuery["sort"],
            }))
          }
        />
      </div>
      <div aria-live="polite" aria-busy={list.isFetching}>
        {body}
      </div>
    </div>
  );
}
