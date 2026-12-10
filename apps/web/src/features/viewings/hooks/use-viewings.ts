"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ViewingStatus } from "@/lib/status-colors";
import { viewingsApi } from "../api/viewings-api";
import type {
  NewViewingInput,
  RescheduleInput,
  Viewing,
  ViewingListQuery,
} from "../types";

export const VIEWINGS_KEY = "viewings";

export function useViewingList(query: ViewingListQuery, enabled = true) {
  return useQuery({
    queryKey: [VIEWINGS_KEY, "list", query],
    queryFn: () => viewingsApi.list(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/**
 * After a change every viewings list reloads, and so do clients: the first
 * viewing turns a lead into an active client (clients.md §4).
 */
function useViewingMutation<TInput>(
  mutationFn: (input: TInput) => Promise<Viewing>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [VIEWINGS_KEY] }),
        queryClient.invalidateQueries({ queryKey: ["clients"] }),
        // The agent's dashboard counts today's viewings.
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]),
  });
}

export const useCreateViewing = () =>
  useViewingMutation((input: NewViewingInput) => viewingsApi.create(input));

export const useRescheduleViewing = (id: string) =>
  useViewingMutation((input: RescheduleInput) =>
    viewingsApi.reschedule(id, input),
  );

/** Reschedules whichever viewing is given: the calendar's drag and drop. */
export const useMoveViewing = () =>
  useViewingMutation(({ id, ...input }: RescheduleInput & { id: string }) =>
    viewingsApi.reschedule(id, input),
  );

export const useChangeViewingStatus = (id: string) =>
  useViewingMutation(
    (input: { status: ViewingStatus; cancelReason?: string }) =>
      viewingsApi.changeStatus(id, input),
  );

export const useSaveFeedback = (id: string) =>
  useViewingMutation((input: { feedback: string; rating: number }) =>
    viewingsApi.saveFeedback(id, input),
  );
