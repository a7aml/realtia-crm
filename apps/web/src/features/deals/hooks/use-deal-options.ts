"use client";

import { useClientList } from "@/features/clients/hooks/use-clients";
import { usePropertyList } from "@/features/properties/hooks/use-properties";
import type { Money } from "@/lib/format";
import type { DealType } from "../types";

const MAX_OPTIONS = 100;
/** Listings a deal can be made on (deals.md §2). */
const OPEN_LISTING = new Set(["AVAILABLE", "RESERVED", "UNDER_OFFER"]);

export interface ListingOption {
  value: string;
  label: string;
  listingType: DealType;
  price: Money;
  isOpen: boolean;
}

/** Clients and listings to filter by, or to start a deal with. */
export function useDealOptions() {
  const clients = useClientList({
    page: 1,
    pageSize: MAX_OPTIONS,
    search: "",
    status: "ALL",
    intent: "ALL",
    leadSourceId: "",
    agentId: "ALL",
    sort: "name",
    order: "asc",
  });
  const properties = usePropertyList({
    page: 1,
    pageSize: MAX_OPTIONS,
    search: "",
    status: "ALL",
    listingType: "ALL",
    propertyType: "ALL",
    minPrice: "",
    maxPrice: "",
    district: "",
    minBedrooms: "",
    listing: "all",
    agentId: "ALL",
    sort: "createdAt",
    order: "desc",
  });
  const clientItems = clients.data?.items ?? [];
  const listingItems: ListingOption[] = (properties.data?.items ?? []).map(
    (property) => ({
      value: property.id,
      label: property.isMine ? property.title : `${property.title} (shared)`,
      listingType: property.listingType,
      price: property.price,
      isOpen: OPEN_LISTING.has(property.status),
    }),
  );
  return {
    clients: clientItems.map((client) => ({
      value: client.id,
      label: `${client.firstName} ${client.lastName}`,
    })),
    /** Lead or active clients: the ones a deal can be made for. */
    eligibleClients: clientItems
      .filter(
        (client) => client.status === "LEAD" || client.status === "ACTIVE",
      )
      .map((client) => ({
        value: client.id,
        label: `${client.firstName} ${client.lastName}`,
      })),
    properties: listingItems,
    openListings: listingItems.filter((listing) => listing.isOpen),
  };
}
