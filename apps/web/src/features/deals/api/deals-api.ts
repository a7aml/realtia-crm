import { apiRequest } from "@/lib/api-client";
import type { ContractStatus, DealStage } from "@/lib/status-colors";
import type {
  DealBoard,
  DealDetail,
  DealFilters,
  DealInput,
  DealList,
  DealListQuery,
  LostReason,
} from "../types";

export interface CounterInput {
  amount: string;
  conditions?: string;
  /** ISO date-time with its offset. */
  expiresAt?: string;
}

export interface OfferInput extends CounterInput {
  madeBy: "CLIENT" | "OWNER";
}

export type OfferAnswer = "accept" | "reject" | "withdraw";

export interface ContractInput {
  type: "SALE" | "RENTAL";
  price?: string;
  deposit?: string | null;
  /** ISO date-time with its offset. */
  startDate: string;
  endDate?: string | null;
  terms?: string | null;
}

const BASE = "/deals";
const DAY_MS = 86_400_000;

/** A yyyy-mm-dd day as the start of that day in the viewer's time zone. */
const startOfDay = (day: string) => new Date(`${day}T00:00:00`);

function filterParams(filters: DealFilters): URLSearchParams {
  const params = new URLSearchParams({ view: filters.view });
  const optional: [string, string][] = [
    ["search", filters.search.trim()],
    ["dealType", filters.dealType],
    ["propertyId", filters.propertyId],
    ["clientId", filters.clientId],
    ["minValue", filters.minValue.trim()],
    ["maxValue", filters.maxValue.trim()],
    ["agentId", filters.agentId],
  ];
  for (const [name, value] of optional) {
    if (value && value !== "ALL") params.set(name, value);
  }
  if (filters.from) params.set("from", startOfDay(filters.from).toISOString());
  // "To" includes the whole day: the API takes "created before".
  if (filters.to) {
    params.set(
      "to",
      new Date(startOfDay(filters.to).getTime() + DAY_MS).toISOString(),
    );
  }
  return params;
}

function listParams(query: DealListQuery): string {
  const params = filterParams(query);
  params.set("page", String(query.page));
  params.set("pageSize", String(query.pageSize));
  if (query.stage !== "ALL") params.set("stage", query.stage);
  return params.toString();
}

/** The API scopes every call to what the signed-in user may see. */
export const dealsApi = {
  board: (filters: DealFilters) =>
    apiRequest<DealBoard>(`${BASE}/board?${filterParams(filters).toString()}`),

  list: (query: DealListQuery) =>
    apiRequest<DealList>(`${BASE}?${listParams(query)}`),

  get: (id: string) => apiRequest<DealDetail>(`${BASE}/${id}`),

  create: (input: DealInput) =>
    apiRequest<DealDetail>(BASE, { method: "POST", body: input }),

  update: (id: string, input: { expectedValue: string; version: number }) =>
    apiRequest<DealDetail>(`${BASE}/${id}`, { method: "PATCH", body: input }),

  move: (
    id: string,
    input: { stage: DealStage; note?: string; version: number },
  ) =>
    apiRequest<DealDetail>(`${BASE}/${id}/stage`, {
      method: "POST",
      body: input,
    }),

  lose: (
    id: string,
    input: { reason: LostReason; note?: string; version: number },
  ) =>
    apiRequest<DealDetail>(`${BASE}/${id}/lose`, {
      method: "POST",
      body: input,
    }),

  /** Offers (offers.md): every write answers with the updated deal. */
  recordOffer: (dealId: string, input: OfferInput) =>
    apiRequest<DealDetail>(`${BASE}/${dealId}/offers`, {
      method: "POST",
      body: input,
    }),

  counterOffer: (dealId: string, offerId: string, input: CounterInput) =>
    apiRequest<DealDetail>(`${BASE}/${dealId}/offers/${offerId}/counter`, {
      method: "POST",
      body: input,
    }),

  answerOffer: (dealId: string, offerId: string, answer: OfferAnswer) =>
    apiRequest<DealDetail>(`${BASE}/${dealId}/offers/${offerId}/${answer}`, {
      method: "POST",
    }),

  /** Contracts (contracts.md): every write answers with the updated deal. */
  createContract: (dealId: string, input: ContractInput) =>
    apiRequest<DealDetail>(`${BASE}/${dealId}/contract`, {
      method: "POST",
      body: input,
    }),

  updateContract: (dealId: string, input: Partial<ContractInput>) =>
    apiRequest<DealDetail>(`${BASE}/${dealId}/contract`, {
      method: "PATCH",
      body: input,
    }),

  deleteContract: (dealId: string) =>
    apiRequest<DealDetail>(`${BASE}/${dealId}/contract`, { method: "DELETE" }),

  changeContractStatus: (
    dealId: string,
    input: {
      status: ContractStatus;
      signedAt?: string;
      terminationReason?: string;
    },
  ) =>
    apiRequest<DealDetail>(`${BASE}/${dealId}/contract/status`, {
      method: "POST",
      body: input,
    }),

  uploadContractDocument: (dealId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiRequest<DealDetail>(`${BASE}/${dealId}/contract/document`, {
      method: "POST",
      body: form,
    });
  },

  contractDocumentLink: (dealId: string) =>
    apiRequest<{ url: string; expiresAt: string }>(
      `${BASE}/${dealId}/contract/document`,
    ),

  reopen: (id: string, input: { version: number }) =>
    apiRequest<DealDetail>(`${BASE}/${id}/reopen`, {
      method: "POST",
      body: input,
    }),
};
