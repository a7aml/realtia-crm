"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Money } from "@/lib/format";
import { apiRequest } from "@/lib/api-client";

interface Group<T> {
  items: T[];
  total: number;
}

export interface SearchResult {
  clients: Group<{
    id: string;
    name: string;
    status: string;
    agentName: string | null;
  }>;
  owners: Group<{
    id: string;
    name: string;
    propertyCount: number;
    agentName: string | null;
  }>;
  properties: Group<{
    id: string;
    title: string;
    status: string;
    listingType: "SALE" | "RENT";
    price: Money;
    shared: boolean;
  }>;
  deals: Group<{
    id: string;
    propertyTitle: string;
    clientName: string;
    stage: string;
  }>;
}

/** global-search.md §1: at least 2 characters. */
export const MIN_QUERY_LENGTH = 2;

/** Results for the typed text (already debounced by the caller). */
export function useGlobalSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ["search", q],
    queryFn: () =>
      apiRequest<SearchResult>(`/search?q=${encodeURIComponent(q)}`),
    enabled: q.length >= MIN_QUERY_LENGTH,
    // The previous results stay while the next ones load.
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: false,
  });
}
