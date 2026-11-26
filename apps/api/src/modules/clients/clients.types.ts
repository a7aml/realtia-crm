import type {
  ClientIntent,
  ClientStatus,
  ListingType,
  PropertyType,
} from '../../generated/prisma/client.js';
import type { SortOrder } from '../../common/pagination/pagination-query.dto.js';
import type { RecordScope } from '../access/record-scope.js';

export type ClientSort = 'name' | 'createdAt';

/** The agent a client is assigned to; `agentId` is the agent's user id. */
export interface ClientAgentRow {
  agentId: string | null;
  agentFirstName: string | null;
  agentLastName: string | null;
}

/** Stored values; decimals as strings, the move-in date as a day. */
export interface PreferenceValues {
  listingType: ListingType | null;
  minBudget: string | null;
  maxBudget: string | null;
  currency: string | null;
  propertyTypes: PropertyType[];
  areas: string[];
  minBedrooms: number | null;
  maxBedrooms: number | null;
  minBathrooms: number | null;
  minSizeSqm: string | null;
  maxSizeSqm: string | null;
  mustHaves: string[];
  /** YYYY-MM-DD */
  moveInDate: string | null;
}

export interface ClientRecord extends ClientAgentRow {
  id: string;
  agentProfileId: string | null;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  intent: ClientIntent;
  status: ClientStatus;
  lostReason: string | null;
  notes: string | null;
  hasPortalAccount: boolean;
  leadSource: { id: string; name: string } | null;
  preferences: PreferenceValues | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ClientListRow extends ClientAgentRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  intent: ClientIntent;
  status: ClientStatus;
  leadSourceName: string | null;
  createdAt: Date;
}

export interface ClientListQuery {
  scope: RecordScope;
  page: number;
  pageSize: number;
  sort: ClientSort;
  order: SortOrder;
  search?: string;
  status?: ClientStatus;
  intent?: ClientIntent;
  leadSourceId?: string;
  /** Admin filter only (the agent's user id). */
  agentId?: string;
}

/** Contact and profile fields an agent may set. */
export interface ClientFields {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  intent: ClientIntent;
  leadSourceId: string | null;
  notes: string | null;
}

export interface ContactKeys {
  email: string | null;
  phone: string | null;
}
