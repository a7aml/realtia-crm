"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type LeadSourceRow,
  leadSourcesApi,
  type StatsQuery,
} from "../api/lead-sources-api";

const KEY = "lead-sources-admin";

export function useLeadSourceStats(query: StatsQuery) {
  return useQuery({
    queryKey: [KEY, query],
    queryFn: () => leadSourcesApi.stats(query),
    select: (data) => data.items,
    placeholderData: keepPreviousData,
  });
}

/** Writes refresh the admin list and every dropdown (["lead-sources"]). */
function useSourceWrite<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [KEY] }),
        queryClient.invalidateQueries({ queryKey: ["lead-sources"] }),
      ]),
  });
}

export const useCreateSource = () =>
  useSourceWrite((name: string) => leadSourcesApi.create(name));

export const useRenameSource = () =>
  useSourceWrite((input: { id: string; name: string }) =>
    leadSourcesApi.rename(input.id, input.name),
  );

export const useSetSourceActive = () =>
  useSourceWrite((input: { id: string; isActive: boolean }) =>
    leadSourcesApi.setActive(input.id, input.isActive),
  );

export const useDeleteSource = () =>
  useSourceWrite((id: string) => leadSourcesApi.remove(id));

/** Moves rows at once (optimistic) and rolls back if the API refuses. */
export function useReorderSources(query: StatsQuery) {
  const queryClient = useQueryClient();
  const key = [KEY, query];
  return useMutation({
    mutationFn: (rows: LeadSourceRow[]) =>
      leadSourcesApi.reorder(rows.map((row) => row.id)),
    onMutate: async (rows) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<{ items: LeadSourceRow[] }>(
        key,
      );
      queryClient.setQueryData(key, { items: rows });
      return { previous };
    },
    onError: (_error, _rows, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [KEY] }),
        queryClient.invalidateQueries({ queryKey: ["lead-sources"] }),
      ]),
  });
}
