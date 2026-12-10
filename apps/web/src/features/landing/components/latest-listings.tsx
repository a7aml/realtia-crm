"use client";

import { ArrowRight, Building } from "lucide-react";
import Link from "next/link";
import { EmptyState, SectionError } from "@/components/data-states";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useListings } from "@/features/portal/api";
import { ListingCard } from "@/features/portal/components/listing-card";
import type { ListingQuery } from "@/features/portal/types";
import { InView } from "./in-view";

const SHOWN = 3;

/** The same query as the listings page's first load: newest first. */
const NEWEST: ListingQuery = {
  page: 1,
  listingType: "ALL",
  propertyType: "ALL",
  minPrice: "",
  maxPrice: "",
  minBedrooms: "",
  district: "",
  sort: "newest",
};

/** The newest available listings, from the public listings page. */
export function LatestListings() {
  const listings = useListings(NEWEST);

  let body: React.ReactNode;
  if (listings.error && !listings.data) {
    body = (
      <SectionError
        error={listings.error}
        onRetry={() => void listings.refetch()}
      />
    );
  } else if (!listings.data) {
    body = (
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: SHOWN }, (_, index) => (
          <Skeleton
            key={index}
            className="aspect-[4/5] w-full rounded-lg"
            aria-label={index === 0 ? "Loading listings" : undefined}
          />
        ))}
      </div>
    );
  } else if (listings.data.items.length === 0) {
    body = (
      <EmptyState
        icon={Building}
        title="No homes listed right now"
        description="New listings appear here as soon as the agency publishes them."
      />
    );
  } else {
    body = (
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {listings.data.items.slice(0, SHOWN).map((listing, index) => (
          <li key={listing.id}>
            <InView index={index} className="h-full">
              <ListingCard listing={listing} />
            </InView>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {body}
      <Link
        href="/listings"
        className={buttonVariants({
          variant: "outline",
          className: "self-start",
        })}
      >
        See all listings
        <ArrowRight aria-hidden="true" />
      </Link>
    </div>
  );
}
