"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { DASHBOARD_KEY } from "@/features/dashboard/hooks/use-dashboard-data";
import { ApiError } from "@/lib/api-error";
import { type ActivityListQuery, activitiesApi } from "../api/activities-api";
import type { ActivityInput } from "../types";

const KEY = "activities";
const PAGE_SIZE = 20;

/** A record's activities, newest first, 20 at a time ("Show more"). */
export function useActivityList(query: ActivityListQuery) {
  return useInfiniteQuery({
    queryKey: [KEY, "list", query],
    queryFn: ({ pageParam }) => activitiesApi.list(query, pageParam, PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    // Not the agent's record (e.g. a shared listing): the section hides at once.
    retry: (count, error) =>
      !(error instanceof ApiError && error.status === 404) && count < 3,
  });
}

/** Every write refreshes the timelines and the dashboard's own feed. */
function useActivityWrite<Input, Output>(
  write: (input: Input) => Promise<Output>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [KEY] }),
        queryClient.invalidateQueries({ queryKey: [DASHBOARD_KEY] }),
      ]);
    },
  });
}

export const useLogActivity = () => useActivityWrite(activitiesApi.create);

export const useUpdateActivity = () =>
  useActivityWrite((input: { id: string; changes: Partial<ActivityInput> }) =>
    activitiesApi.update(input.id, input.changes),
  );

export const useDeleteActivity = () =>
  useActivityWrite((input: { id: string; reason?: string }) =>
    activitiesApi.remove(input.id, input.reason),
  );
