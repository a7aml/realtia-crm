import type { UserStatus } from '../../generated/prisma/client.js';
import type { SortOrder } from '../../common/pagination/pagination-query.dto.js';

/** An agent account: the user plus their agent profile. */
export interface AgentRecord {
  id: string; // user id (used in URLs)
  profileId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  licenseNumber: string | null;
  /** Decimal as string, e.g. "2.50". */
  commissionRate: string | null;
}

export interface AgentListRow extends Omit<AgentRecord, 'mustChangePassword'> {
  activeDeals: number;
  /** Decimal as string. */
  wonThisMonth: string;
}

export interface AgentStatsRow {
  activeClients: number;
  activeDeals: number;
  wonMonthCount: number;
  wonMonthValue: string;
  wonYearCount: number;
  wonYearValue: string;
  pendingCommissionCount: number;
  pendingCommissionValue: string;
}

export interface OpenRecordCounts {
  clients: number;
  owners: number;
  properties: number;
  deals: number;
}

export type AgentSort = 'name' | 'createdAt' | 'wonValue';

export interface AgentListFilter {
  page: number;
  pageSize: number;
  search?: string;
  status?: UserStatus;
  sort: AgentSort;
  order: SortOrder;
}

export interface NewAgent {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  licenseNumber: string | null;
  commissionRate: string;
  passwordHash: string;
}

export interface AgentChanges {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  licenseNumber?: string | null;
  commissionRate?: string;
}
