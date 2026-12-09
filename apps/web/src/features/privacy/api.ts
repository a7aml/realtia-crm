"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import type {
  MyPrivacyRequest,
  PrivacyFilters,
  PrivacyKind,
  PrivacyRecordType,
  PrivacyRequestDetail,
  PrivacyRequestPage,
} from "./types";

type Download = { url: string; expiresAt: string };

const MINE_KEY = ["privacy", "mine"] as const;
const ADMIN_KEY = ["privacy", "admin"] as const;
/** A copy is built in about a minute: refresh while one is being made. */
const BUILDING_REFRESH_MS = 4_000;

const isBuilding = (rows: { kind: PrivacyKind; status: string }[] = []) =>
  rows.some((row) => row.kind === "ACCESS" && row.status === "PENDING");

/** Hands a 5-minute link to the browser to save. */
const save = ({ url }: Download) => window.location.assign(url);

// ── Portal ─────────────────────────────────────────────────────────────

export function useMyPrivacyRequests() {
  return useQuery({
    queryKey: MINE_KEY,
    queryFn: () => apiRequest<MyPrivacyRequest[]>("/privacy/my-requests"),
    refetchInterval: (query) =>
      isBuilding(query.state.data) ? BUILDING_REFRESH_MS : false,
  });
}

function useMineMutation<TInput>(
  request: (input: TInput) => Promise<MyPrivacyRequest>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSettled: () => queryClient.invalidateQueries({ queryKey: MINE_KEY }),
  });
}

export const useRequestCopy = () =>
  useMineMutation(() =>
    apiRequest<MyPrivacyRequest>("/privacy/access", { method: "POST" }),
  );

export const useRequestErasure = () =>
  useMineMutation((email: string) =>
    apiRequest<MyPrivacyRequest>("/privacy/erasure", {
      method: "POST",
      body: { email },
    }),
  );

export const useCancelErasure = () =>
  useMineMutation((id: string) =>
    apiRequest<MyPrivacyRequest>(`/privacy/erasure/${id}/cancel`, {
      method: "POST",
    }),
  );

export function useDownloadMyCopy() {
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<Download>(`/privacy/access/${id}/download`),
    onSuccess: save,
  });
}

// ── Admin ──────────────────────────────────────────────────────────────

export function usePrivacyRequests(filters: PrivacyFilters) {
  const params = new URLSearchParams({ page: String(filters.page) });
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.kind !== "all") params.set("kind", filters.kind);
  return useQuery({
    queryKey: [...ADMIN_KEY, "list", params.toString()],
    queryFn: () =>
      apiRequest<PrivacyRequestPage>(
        `/admin/privacy-requests?${params.toString()}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function usePrivacyRequest(id: string) {
  return useQuery({
    queryKey: [...ADMIN_KEY, "detail", id],
    queryFn: () =>
      apiRequest<PrivacyRequestDetail>(`/admin/privacy-requests/${id}`),
    refetchInterval: (query) =>
      query.state.data && isBuilding([query.state.data])
        ? BUILDING_REFRESH_MS
        : false,
  });
}

function useAdminMutation<TInput>(
  request: (input: TInput) => Promise<PrivacyRequestDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (detail) =>
      queryClient.setQueryData([...ADMIN_KEY, "detail", detail.id], detail),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ADMIN_KEY }),
  });
}

export const useCreatePrivacyRequest = () =>
  useAdminMutation(
    (input: {
      kind: PrivacyKind;
      recordType: PrivacyRecordType;
      recordId: string;
    }) =>
      apiRequest<PrivacyRequestDetail>("/admin/privacy-requests", {
        method: "POST",
        body: {
          kind: input.kind,
          [input.recordType === "CLIENT" ? "clientId" : "ownerId"]:
            input.recordId,
        },
      }),
  );

export const useApproveErasure = (id: string) =>
  useAdminMutation((name: string) =>
    apiRequest<PrivacyRequestDetail>(`/admin/privacy-requests/${id}/approve`, {
      method: "POST",
      body: { name },
    }),
  );

export const useRefuseErasure = (id: string) =>
  useAdminMutation((reason: string) =>
    apiRequest<PrivacyRequestDetail>(`/admin/privacy-requests/${id}/refuse`, {
      method: "POST",
      body: { reason },
    }),
  );

export function useDownloadCopy() {
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<Download>(`/admin/privacy-requests/${id}/download`),
    onSuccess: save,
  });
}
