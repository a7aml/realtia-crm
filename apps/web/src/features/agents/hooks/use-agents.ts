"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { agentsApi, type NewAgentInput } from "../api/agents-api";
import type { AgentInput, AgentListQuery } from "../types";

const KEY = "agents";

export function useAgentList(query: AgentListQuery) {
  return useQuery({
    queryKey: [KEY, "list", query],
    queryFn: () => agentsApi.list(query),
    // Keeps the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useAgent(id: string) {
  return useQuery({
    queryKey: [KEY, "detail", id],
    queryFn: () => agentsApi.get(id),
  });
}

export function useOpenRecords(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [KEY, "open-records", id],
    queryFn: () => agentsApi.openRecords(id),
    enabled,
  });
}

/** After a change, every agents query and the admin dashboard reload. */
function useAgentMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [KEY] }),
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] }),
      ]);
    },
  });
}

export const useCreateAgent = () =>
  useAgentMutation((input: NewAgentInput) => agentsApi.create(input));

export const useUpdateAgent = (id: string) =>
  useAgentMutation((input: Partial<AgentInput>) => agentsApi.update(id, input));

export const useResetAgentPassword = () =>
  useAgentMutation((id: string) => agentsApi.resetPassword(id));

export const useSuspendAgent = () =>
  useAgentMutation((id: string) => agentsApi.suspend(id));

export const useReactivateAgent = () =>
  useAgentMutation((id: string) => agentsApi.reactivate(id));

export const useDeleteAgent = () =>
  useAgentMutation((id: string) => agentsApi.remove(id));

const MAX_AGENTS = 100;

/**
 * Agents for filter menus (all statuses: a suspended agent still has
 * history). Values are agent user ids.
 */
export function useAgentOptions() {
  return useQuery({
    queryKey: ["agents", "options"],
    queryFn: () =>
      agentsApi.list({
        page: 1,
        pageSize: MAX_AGENTS,
        search: "",
        status: "ALL",
        sort: "name",
        order: "asc",
      }),
    select: (list) =>
      list.items.map((agent) => ({
        value: agent.id,
        label: `${agent.firstName} ${agent.lastName}`,
      })),
  });
}

/** Active agents only: the ones work can be reassigned to. */
export function useActiveAgentOptions() {
  return useQuery({
    queryKey: ["agents", "options", "active"],
    queryFn: () =>
      agentsApi.list({
        page: 1,
        pageSize: MAX_AGENTS,
        search: "",
        status: "ACTIVE",
        sort: "name",
        order: "asc",
      }),
    select: (list) =>
      list.items.map((agent) => ({
        value: agent.id,
        label: `${agent.firstName} ${agent.lastName}`,
      })),
  });
}
