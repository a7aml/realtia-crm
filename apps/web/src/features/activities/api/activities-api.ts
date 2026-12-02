import type { RecordType } from "@/features/documents/types";
import { apiRequest } from "@/lib/api-client";
import type {
  Activity,
  ActivityInput,
  ActivityPage,
  ActivityType,
} from "../types";

const BASE = "/activities";

export interface ActivityListQuery {
  record: { type: RecordType; id: string };
  type: ActivityType | "ALL";
}

export const activitiesApi = {
  list: (query: ActivityListQuery, page: number, pageSize: number) => {
    const params = new URLSearchParams({
      recordType: query.record.type,
      recordId: query.record.id,
      page: String(page),
      pageSize: String(pageSize),
    });
    if (query.type !== "ALL") params.set("type", query.type);
    return apiRequest<ActivityPage>(`${BASE}?${params.toString()}`);
  },

  create: (
    input: ActivityInput & { record: { type: RecordType; id: string } },
  ) => apiRequest<Activity>(BASE, { method: "POST", body: input }),

  update: (id: string, input: Partial<ActivityInput>) =>
    apiRequest<Activity>(`${BASE}/${id}`, { method: "PATCH", body: input }),

  remove: (id: string, reason?: string) =>
    apiRequest<void>(`${BASE}/${id}`, {
      method: "DELETE",
      body: reason ? { reason } : undefined,
    }),
};
