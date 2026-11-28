import { apiRequest } from "@/lib/api-client";

/** What to move (reassignment.md §3). */
export type ReassignRequest =
  | { mode: "SELECTED"; clientIds: string[]; ownerIds: string[] }
  | { mode: "ALL_FROM_AGENT"; fromAgentId: string };

export interface ReassignCounts {
  clients: number;
  owners: number;
  properties: number;
  openDeals: number;
  upcomingViewings: number;
  openTasks: number;
}

export interface ReassignReport extends ReassignCounts {
  cancelledViewings: number;
}

export interface ReassignConflict {
  viewingId: string;
  scheduledAt: string;
  durationMinutes: number;
  propertyTitle: string;
  clientName: string;
  clashesWith: { id: string; scheduledAt: string; propertyTitle: string };
}

export interface ReassignPreview {
  target: { id: string; firstName: string; lastName: string };
  counts: ReassignCounts;
  total: number;
  runsAsJob: boolean;
  conflicts: ReassignConflict[];
  snapshot: string;
}

export interface ReassignResult {
  status: "COMPLETED" | "QUEUED";
  jobId: string | null;
  report: ReassignReport | null;
}

export interface ReassignJob {
  id: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  totalRoots: number;
  doneRoots: number;
  report: ReassignReport | null;
  error: string | null;
}

export interface UnassignedAgent {
  id: string;
  firstName: string;
  lastName: string;
  clients: number;
  owners: number;
  properties: number;
  openDeals: number;
}

export type ConflictDecision = "KEEP" | "CANCEL";

const BASE = "/admin/reassignments";

/** Admins only (the API answers 403 to anyone else). */
export const reassignmentApi = {
  preview: (request: ReassignRequest, toAgentId: string) =>
    apiRequest<ReassignPreview>(`${BASE}/preview`, {
      method: "POST",
      body: { ...request, toAgentId },
    }),

  confirm: (
    request: ReassignRequest,
    toAgentId: string,
    snapshot: string,
    decisions: Record<string, ConflictDecision>,
  ) =>
    apiRequest<ReassignResult>(`${BASE}/confirm`, {
      method: "POST",
      body: {
        ...request,
        toAgentId,
        snapshot,
        decisions: Object.entries(decisions).map(([viewingId, decision]) => ({
          viewingId,
          decision,
        })),
      },
    }),

  job: (id: string) => apiRequest<ReassignJob>(`${BASE}/jobs/${id}`),

  unassigned: () =>
    apiRequest<{ items: UnassignedAgent[] }>(`${BASE}/unassigned`),
};
