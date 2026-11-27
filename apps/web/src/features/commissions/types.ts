import type { Money } from "@/lib/format";
import type { CommissionStatus } from "@/lib/status-colors";

/** The API's shapes (apps/api/src/modules/commissions/dto). */
export type CommissionsMode = "agent" | "admin";
export type CommissionBasis = "SALE" | "RENTAL";
export type CancelReason = "DEAL_FELL_THROUGH" | "ERROR" | "OTHER";
export type CommissionPeriod =
  "all" | "this-month" | "last-month" | "this-quarter" | "this-year" | "custom";
export type CommissionSort = "wonAt" | "amount" | "status";

export const BASIS_LABELS: Record<CommissionBasis, string> = {
  SALE: "Sale",
  RENTAL: "Rent",
};

export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  DEAL_FELL_THROUGH: "Deal fell through",
  ERROR: "Recorded in error",
  OTHER: "Other",
};

export const PERIOD_LABELS: Record<CommissionPeriod, string> = {
  all: "All time",
  "this-month": "This month",
  "last-month": "Last month",
  "this-quarter": "This quarter",
  "this-year": "This year",
  custom: "Custom range",
};

export interface PersonRef {
  id: string;
  firstName: string;
  lastName: string;
}

export interface Commission {
  id: string;
  status: CommissionStatus;
  amount: Money;
  rate: string | null;
  basis: CommissionBasis | null;
  wonAt: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  paymentReference: string | null;
  cancelledAt: string | null;
  cancelReason: CancelReason | null;
  cancelNote: string | null;
  agent: PersonRef;
  deal: {
    id: string;
    dealType: "SALE" | "RENT";
    finalValue: Money | null;
    propertyId: string;
    propertyTitle: string;
    clientName: string;
  };
  nextStatuses: CommissionStatus[];
  canAdjust: boolean;
}

export interface CommissionDetail extends Commission {
  adjustments: {
    id: string;
    oldAmount: Money;
    newAmount: Money;
    reason: string;
    adjustedAt: string;
    adjustedBy: PersonRef | null;
  }[];
  history: { id: string; action: string; at: string; by: PersonRef | null }[];
}

export interface CommissionList {
  items: Commission[];
  page: number;
  pageSize: number;
  total: number;
}

export interface StatusTotal {
  count: number;
  amount: Money;
}

export interface CommissionTotals {
  pending: StatusTotal;
  approved: StatusTotal;
  paid: StatusTotal;
  cancelled: StatusTotal;
}

/** Filters ("ALL" / "" mean none). */
export interface CommissionFilters {
  period: CommissionPeriod;
  from: string;
  to: string;
  basis: CommissionBasis | "ALL";
  agentId: string;
}

export interface CommissionListQuery extends CommissionFilters {
  status: CommissionStatus | "ALL";
  sort: CommissionSort;
  order: "asc" | "desc";
  page: number;
  pageSize: number;
}

export const COMMISSIONS_BASE_PATH: Record<CommissionsMode, string> = {
  agent: "/commissions",
  admin: "/admin/commissions",
};

export const personName = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`;
