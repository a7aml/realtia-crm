"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DocumentType } from "@/features/documents/types";
import { apiRequest } from "@/lib/api-client";
import { ApiError } from "@/lib/api-error";
import type {
  OwnerDocument,
  OwnerHome,
  OwnerMe,
  OwnerProperty,
  OwnerPropertyCard,
  OwnerViewing,
} from "./types";

const KEY = "owner-portal";

/** An account the agent has not linked yet (owner-portal.md §1). */
export const isNotLinked = (error: unknown) =>
  error instanceof ApiError && error.code === "OWNER_PORTAL_NOT_LINKED";

const noRetryWhenNotLinked = (count: number, error: unknown) =>
  !isNotLinked(error) && count < 2;

export function useOwnerMe() {
  return useQuery({
    queryKey: [KEY, "me"],
    queryFn: () => apiRequest<OwnerMe>("/owner/me"),
    retry: noRetryWhenNotLinked,
  });
}

export function useOwnerHome() {
  return useQuery({
    queryKey: [KEY, "home"],
    queryFn: () => apiRequest<OwnerHome>("/owner/home"),
  });
}

export function useOwnerProperties() {
  return useQuery({
    queryKey: [KEY, "properties"],
    queryFn: () => apiRequest<OwnerPropertyCard[]>("/owner/properties"),
  });
}

export function useOwnerProperty(id: string) {
  return useQuery({
    queryKey: [KEY, "properties", id],
    queryFn: () => apiRequest<OwnerProperty>(`/owner/properties/${id}`),
    retry: false,
  });
}

export function useOwnerViewings() {
  return useQuery({
    queryKey: [KEY, "viewings"],
    queryFn: () => apiRequest<OwnerViewing[]>("/owner/viewings"),
  });
}

export const ownerContractLink = (dealId: string) =>
  apiRequest<{ url: string; expiresAt: string }>(
    `/owner/deals/${dealId}/contract-document`,
  );

export function useOwnerDocuments() {
  return useQuery({
    queryKey: [KEY, "documents"],
    queryFn: () => apiRequest<OwnerDocument[]>("/owner/documents"),
  });
}

export const ownerDocumentLink = (id: string) =>
  apiRequest<{ url: string; expiresAt: string }>(
    `/owner/documents/${id}/download`,
  );

export function useUploadOwnerDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      file: File;
      type: DocumentType;
      propertyId: string | null;
    }) => {
      const form = new FormData();
      form.append("type", input.type);
      if (input.propertyId) form.append("propertyId", input.propertyId);
      form.append("file", input.file);
      return apiRequest<OwnerDocument>("/owner/documents", {
        method: "POST",
        body: form,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}
