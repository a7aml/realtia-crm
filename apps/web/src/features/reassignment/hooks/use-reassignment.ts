"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type ConflictDecision,
  type ReassignRequest,
  reassignmentApi,
} from "../api/reassignment-api";

const KEY = "reassignment";
/** How often a running job is checked. */
const JOB_POLL_MS = 1500;

export function useUnassignedWork() {
  return useQuery({
    queryKey: [KEY, "unassigned"],
    queryFn: reassignmentApi.unassigned,
    select: (data) => data.items,
  });
}

export function usePreview() {
  return useMutation({
    mutationFn: (input: { request: ReassignRequest; toAgentId: string }) =>
      reassignmentApi.preview(input.request, input.toAgentId),
  });
}

/** Everything an agent owns may have changed: refresh what lists it. */
async function refreshAll(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all(
    [KEY, "clients", "owners", "properties", "deals", "viewings", "agents"].map(
      (key) => queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  );
}

export function useConfirm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      request: ReassignRequest;
      toAgentId: string;
      snapshot: string;
      decisions: Record<string, ConflictDecision>;
    }) =>
      reassignmentApi.confirm(
        input.request,
        input.toAgentId,
        input.snapshot,
        input.decisions,
      ),
    onSuccess: async (result) => {
      if (result.status === "COMPLETED") await refreshAll(queryClient);
    },
  });
}

/** A queued job, checked until it finishes (reassignment.md §3). */
export function useReassignJob(id: string | null) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: [KEY, "job", id],
    queryFn: async () => {
      const job = await reassignmentApi.job(id ?? "");
      if (job.status === "COMPLETED") await refreshAll(queryClient);
      return job;
    },
    enabled: id !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "COMPLETED" || status === "FAILED"
        ? false
        : JOB_POLL_MS;
    },
  });
}
