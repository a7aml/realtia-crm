import type {
  ListingType,
  OwnerType,
  PropertyStatus,
} from '../../generated/prisma/client.js';
import type { SortOrder } from '../../common/pagination/pagination-query.dto.js';
import type { RecordScope } from '../access/record-scope.js';

export type OwnerSort = 'name' | 'createdAt';

/** The agent an owner is assigned to, by the agent's user id. */
export interface OwnerAgentRow {
  agentId: string | null;
  agentFirstName: string | null;
  agentLastName: string | null;
}

export interface OwnerRecord extends OwnerAgentRow {
  id: string;
  type: OwnerType;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OwnerListRow extends OwnerAgentRow {
  id: string;
  type: OwnerType;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  createdAt: Date;
  propertyCount: number;
}

export interface OwnerPropertyRow {
  id: string;
  title: string;
  status: PropertyStatus;
  listingType: ListingType;
  price: string;
  currency: string;
}

export interface OwnerListQuery {
  scope: RecordScope;
  page: number;
  pageSize: number;
  sort: OwnerSort;
  order: SortOrder;
  search?: string;
  type?: OwnerType;
  /** Admin filter only; an agent's scope already fixes the agent. */
  agentId?: string;
}

/** Contact and profile fields an agent may set. */
export interface OwnerFields {
  type: OwnerType;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
}

export interface NewOwner extends OwnerFields {
  assignedAgentId: string;
}

export interface ContactKeys {
  email: string | null;
  phone: string | null;
}
