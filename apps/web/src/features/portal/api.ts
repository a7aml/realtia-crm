"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ClientPreferences } from "@/features/clients/types";
import { apiRequest } from "@/lib/api-client";
import type {
  ClientDeal,
  ClientDealItem,
  ClientDocument,
  ClientUploadType,
  ClientViewing,
  ListingDetail,
  ListingPage,
  ListingQuery,
  PortalHome,
  PortalMe,
  PortalPreferences,
  SavedListing,
} from "./types";

const KEY = "portal";
const PAGE_SIZE = 12;

function listingParams(query: ListingQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(PAGE_SIZE),
    sort: query.sort,
  });
  if (query.listingType !== "ALL") params.set("listingType", query.listingType);
  if (query.propertyType !== "ALL") {
    params.set("propertyType", query.propertyType);
  }
  if (query.minPrice) params.set("minPrice", query.minPrice);
  if (query.maxPrice) params.set("maxPrice", query.maxPrice);
  if (query.minBedrooms) params.set("minBedrooms", query.minBedrooms);
  if (query.district) params.set("district", query.district);
  return params.toString();
}

// ── Public listings ───────────────────────────────────────────────────

export function useListings(query: ListingQuery) {
  return useQuery({
    queryKey: ["public-listings", query],
    queryFn: () =>
      apiRequest<ListingPage>(`/public/listings?${listingParams(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useDistricts() {
  return useQuery({
    queryKey: ["public-listings", "districts"],
    queryFn: () => apiRequest<string[]>("/public/listings/districts"),
    staleTime: 5 * 60_000,
  });
}

export function useListing(id: string) {
  return useQuery({
    queryKey: ["public-listings", "detail", id],
    queryFn: () => apiRequest<ListingDetail>(`/public/listings/${id}`),
    retry: false,
  });
}

// ── The signed-in client ──────────────────────────────────────────────

export function usePortalMe(enabled = true) {
  return useQuery({
    queryKey: [KEY, "me"],
    queryFn: () => apiRequest<PortalMe>("/portal/me"),
    enabled,
  });
}

export function usePortalHome() {
  return useQuery({
    queryKey: [KEY, "home"],
    queryFn: () => apiRequest<PortalHome>("/portal/home"),
  });
}

export function useSaved() {
  return useQuery({
    queryKey: [KEY, "saved"],
    queryFn: () => apiRequest<SavedListing[]>("/portal/saved"),
  });
}

/** Which listings the client saved; only asked for when signed in. */
export function useSavedIds(enabled: boolean) {
  return useQuery({
    queryKey: [KEY, "saved", "ids"],
    queryFn: () => apiRequest<string[]>("/portal/saved/ids"),
    enabled,
    select: (ids) => new Set(ids),
  });
}

function usePortalWrite<Input, Output>(
  write: (input: Input) => Promise<Output>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}

export const useToggleSaved = () =>
  usePortalWrite((input: { propertyId: string; save: boolean }) =>
    apiRequest<void>(`/portal/saved/${input.propertyId}`, {
      method: input.save ? "PUT" : "DELETE",
    }),
  );

export function usePortalPreferences() {
  return useQuery({
    queryKey: [KEY, "preferences"],
    queryFn: () => apiRequest<PortalPreferences>("/portal/preferences"),
  });
}

export const savePortalPreferences = (input: Partial<ClientPreferences>) =>
  apiRequest<PortalPreferences>("/portal/preferences", {
    method: "PUT",
    body: input,
  });

export function useClientViewings() {
  return useQuery({
    queryKey: [KEY, "viewings"],
    queryFn: () => apiRequest<ClientViewing[]>("/portal/viewings"),
  });
}

export const useRequestViewing = () =>
  usePortalWrite((input: { propertyId: string; scheduledAt: string }) =>
    apiRequest<ClientViewing>("/portal/viewings", {
      method: "POST",
      body: input,
    }),
  );

export const useCancelViewing = () =>
  usePortalWrite((input: { id: string; reason: string }) =>
    apiRequest<ClientViewing>(`/portal/viewings/${input.id}/cancel`, {
      method: "POST",
      body: { reason: input.reason },
    }),
  );

/** The agent's view: a client's saved listings. */
export function useClientSavedListings(clientId: string) {
  return useQuery({
    queryKey: ["clients", clientId, "saved-listings"],
    queryFn: () =>
      apiRequest<
        { id: string; title: string; status: string; savedAt: string }[]
      >(`/clients/${clientId}/saved-listings`),
  });
}

// ── Part 2: deals, contracts, documents ───────────────────────────────

export function useClientDeals() {
  return useQuery({
    queryKey: [KEY, "deals"],
    queryFn: () => apiRequest<ClientDealItem[]>("/portal/deals"),
  });
}

export function useClientDeal(id: string) {
  return useQuery({
    queryKey: [KEY, "deals", id],
    queryFn: () => apiRequest<ClientDeal>(`/portal/deals/${id}`),
    retry: false,
  });
}

export const contractDocumentLink = (dealId: string) =>
  apiRequest<{ url: string; expiresAt: string }>(
    `/portal/deals/${dealId}/contract-document`,
  );

export function useClientDocuments() {
  return useQuery({
    queryKey: [KEY, "documents"],
    queryFn: () => apiRequest<ClientDocument[]>("/portal/documents"),
  });
}

export const clientDocumentLink = (id: string) =>
  apiRequest<{ url: string; expiresAt: string }>(
    `/portal/documents/${id}/download`,
  );

export const useUploadClientDocument = () =>
  usePortalWrite((input: { file: File; type: ClientUploadType }) => {
    const form = new FormData();
    form.append("type", input.type);
    form.append("file", input.file);
    return apiRequest<ClientDocument>("/portal/documents", {
      method: "POST",
      body: form,
    });
  });
