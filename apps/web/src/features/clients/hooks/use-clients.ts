"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ClientStatus } from "@/lib/status-colors";
import { clientsApi } from "../api/clients-api";
import type {
  ClientDetail,
  ClientInput,
  ClientListQuery,
  ClientPreferences,
} from "../types";

export const CLIENTS_KEY = "clients";

export function useClientList(query: ClientListQuery) {
  return useQuery({
    queryKey: [CLIENTS_KEY, "list", query],
    queryFn: () => clientsApi.list(query),
    // Keeps the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useClient(id: string, enabled = true) {
  return useQuery({
    queryKey: [CLIENTS_KEY, "detail", id],
    queryFn: () => clientsApi.get(id),
    enabled,
  });
}

/** Lead sources change rarely: cached for the session. */
export function useLeadSources() {
  return useQuery({
    queryKey: ["lead-sources"],
    queryFn: clientsApi.leadSources,
    select: (data) => data.items,
    staleTime: Infinity,
  });
}

/** A changed client goes straight into its detail cache; lists reload. */
function useClientMutation<TInput>(
  mutationFn: (input: TInput) => Promise<ClientDetail | void>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (result) => {
      if (result) {
        queryClient.setQueryData([CLIENTS_KEY, "detail", result.id], result);
      }
      await queryClient.invalidateQueries({ queryKey: [CLIENTS_KEY, "list"] });
    },
  });
}

export const useCreateClient = () =>
  useClientMutation((input: ClientInput) => clientsApi.create(input));

export const useUpdateClient = (id: string) =>
  useClientMutation((input: Partial<ClientInput>) =>
    clientsApi.update(id, input),
  );

export const useChangeClientStatus = (id: string) =>
  useClientMutation((input: { status: ClientStatus; lostReason?: string }) =>
    clientsApi.changeStatus(id, input),
  );

export const useSavePreferences = (id: string) =>
  useClientMutation((preferences: Partial<ClientPreferences>) =>
    clientsApi.savePreferences(id, preferences),
  );

export const useDeleteClient = () =>
  useClientMutation((id: string) => clientsApi.remove(id));
