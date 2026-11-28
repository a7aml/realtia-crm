"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { exportsApi, reportsApi } from "../api/reports-api";
import type {
  ExportItem,
  ReportFilters,
  ReportType,
  TableWindow,
} from "../types";

const REPORTS_KEY = "reports";
const EXPORTS_KEY = "exports";
/** reports.md §4: the exports page refreshes on its own while work is queued. */
const EXPORT_POLL_MS = 3_000;

/** One report; the previous figures stay visible while new filters load. */
export function useReport<S, C>(
  type: ReportType,
  filters: ReportFilters,
  table: TableWindow,
  enabled = true,
) {
  return useQuery({
    queryKey: [REPORTS_KEY, type, filters, table],
    queryFn: () => reportsApi.report<S, C>(type, filters, table),
    placeholderData: keepPreviousData,
    enabled,
  });
}

const isPending = (item: ExportItem) =>
  item.status === "QUEUED" || item.status === "RUNNING";

export function useExports() {
  return useQuery({
    queryKey: [EXPORTS_KEY],
    queryFn: exportsApi.list,
    refetchInterval: (query) =>
      query.state.data?.some(isPending) ? EXPORT_POLL_MS : false,
  });
}

export function useCreateExport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      type,
      filters,
    }: {
      type: ReportType;
      filters: ReportFilters;
    }) => exportsApi.create(type, filters),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [EXPORTS_KEY] }),
  });
}

/** Asks for a 5-minute link, then hands it to the browser to save. */
export function useDownloadExport() {
  return useMutation({
    mutationFn: (id: string) => exportsApi.download(id),
    onSuccess: ({ url }) => {
      window.location.assign(url);
    },
  });
}
