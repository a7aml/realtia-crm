"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { auditFilterParams, auditLogApi } from "../api/audit-log-api";
import type { AuditFilters } from "../types";

const KEY = "audit-log";

/** Newest first, 50 at a time; "Load more" asks for the next page. */
export function useAuditLog(filters: AuditFilters, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [KEY, "entries", filters],
    queryFn: ({ pageParam }) => auditLogApi.page(filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useAuditActors() {
  return useQuery({
    queryKey: [KEY, "actors"],
    queryFn: auditLogApi.actors,
  });
}

/** The same filters, as a queued CSV export (audit-log.md §6). */
export function useExportAuditLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (filters: AuditFilters) =>
      apiRequest("/exports", {
        method: "POST",
        body: { reportType: "audit-log", ...auditFilterParams(filters) },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["exports"] }),
  });
}
