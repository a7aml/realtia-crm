"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ownersApi } from "../api/owners-api";
import type { OwnerInput, OwnerListQuery } from "../types";

const KEY = "owners";

export function useOwnerList(query: OwnerListQuery) {
  return useQuery({
    queryKey: [KEY, "list", query],
    queryFn: () => ownersApi.list(query),
    // Keeps the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useOwner(id: string, enabled = true) {
  return useQuery({
    queryKey: [KEY, "detail", id],
    queryFn: () => ownersApi.get(id),
    enabled,
  });
}

/** After a change, every owners query reloads. */
function useOwnerMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}

export const useCreateOwner = () =>
  useOwnerMutation((input: OwnerInput) => ownersApi.create(input));

export const useUpdateOwner = (id: string) =>
  useOwnerMutation((input: Partial<OwnerInput>) => ownersApi.update(id, input));

export const useDeleteOwner = () =>
  useOwnerMutation((id: string) => ownersApi.remove(id));
