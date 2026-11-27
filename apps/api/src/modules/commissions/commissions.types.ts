import type {
  CommissionBasis,
  CommissionCancelReason,
  CommissionStatus,
  ListingType,
} from '../../generated/prisma/client.js';
import type { RecordScope } from '../access/record-scope.js';

/** A commission with its deal, listing and agent. Money as text. */
export interface CommissionRow {
  id: string;
  status: CommissionStatus;
  amount: string;
  currency: string;
  rate: string | null;
  basis: CommissionBasis | null;
  wonAt: Date | null;
  approvedAt: Date | null;
  paidAt: Date | null;
  paymentReference: string | null;
  cancelledAt: Date | null;
  cancelReason: CommissionCancelReason | null;
  cancelNote: string | null;
  createdAt: Date;
  /** The agent profile id (access only). */
  agentProfileId: string;
  agentId: string;
  agentFirstName: string;
  agentLastName: string;
  dealId: string;
  dealType: ListingType;
  finalValue: string | null;
  propertyId: string;
  propertyTitle: string;
  clientFirstName: string;
  clientLastName: string;
}

export const COMMISSION_SORTS = ['wonAt', 'amount', 'status'] as const;
export type CommissionSort = (typeof COMMISSION_SORTS)[number];

export interface CommissionFilters {
  scope: RecordScope;
  /** Admin filter only (the agent user id). */
  agentId?: string;
  basis?: CommissionBasis;
  /** Won at or after / before (instants). */
  wonFrom?: Date;
  wonTo?: Date;
}

export interface CommissionListQuery extends CommissionFilters {
  status?: CommissionStatus;
  sort: CommissionSort;
  order: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface StatusTotalRow {
  status: CommissionStatus;
  count: number;
  /** Sum in the agency currency (decimal string). */
  total: string;
}

/** The locked core of a commission, for writes. */
export interface CommissionCore {
  id: string;
  status: CommissionStatus;
  amount: string;
}

export interface AdjustmentRow {
  id: string;
  oldAmount: string;
  newAmount: string;
  reason: string;
  adjustedAt: Date;
  adjustedById: string | null;
  adjustedByFirstName: string | null;
  adjustedByLastName: string | null;
}

export interface HistoryRow {
  id: string;
  action: string;
  createdAt: Date;
  actorId: string | null;
  actorFirstName: string | null;
  actorLastName: string | null;
  changes: unknown;
}
