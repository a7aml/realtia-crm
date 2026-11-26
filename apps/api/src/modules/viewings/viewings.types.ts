import type { ViewingStatus } from '../../generated/prisma/client.js';
import type { SortOrder } from '../../common/pagination/pagination-query.dto.js';
import type { RecordScope } from '../access/record-scope.js';

/** A viewing with the names around it, as one query reads it. */
export interface ViewingRow {
  id: string;
  scheduledAt: Date;
  durationMinutes: number;
  status: ViewingStatus;
  notes: string | null;
  cancelReason: string | null;
  feedback: string | null;
  rating: number | null;
  /** The booking agent's profile id (access only). */
  agentProfileId: string;
  agentId: string;
  agentFirstName: string;
  agentLastName: string;
  propertyId: string;
  propertyTitle: string;
  propertyDistrict: string | null;
  /** The listing agent's profile id (access only). */
  propertyAgentProfileId: string | null;
  clientId: string;
  clientFirstName: string;
  clientLastName: string;
}

export interface ViewingListQuery {
  scope: RecordScope;
  page: number;
  pageSize: number;
  order: SortOrder;
  from?: Date;
  to?: Date;
  status?: ViewingStatus;
  propertyId?: string;
  clientId?: string;
  /** Admin filter only (the agent's user id). */
  agentId?: string;
}

export interface NewViewing {
  agentId: string;
  clientId: string;
  propertyId: string;
  scheduledAt: Date;
  durationMinutes: number;
  notes: string | null;
}

/** The time slot a viewing takes, for the overlap check. */
export interface Slot {
  agentProfileId: string;
  propertyId: string;
  start: Date;
  end: Date;
  /** The viewing being moved, which does not conflict with itself. */
  excludeId: string | null;
}
