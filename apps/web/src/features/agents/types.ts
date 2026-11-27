import type { Money } from "@/lib/format";

// Mirrors the API's agents contract (apps/api/src/modules/agents/dto).
export type AgentStatus = "ACTIVE" | "SUSPENDED";
export type AgentSort = "name" | "createdAt" | "wonValue";
export type SortOrder = "asc" | "desc";

interface AgentBase {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  licenseNumber: string | null;
  /** % of the sale price, e.g. "2.00"; null uses the agency default. */
  saleCommissionRate: string | null;
  /** % of the monthly rent, e.g. "100.00" (one month); null uses the default. */
  rentalCommissionRate: string | null;
  status: AgentStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AgentListItem extends AgentBase {
  activeDeals: number;
  wonThisMonth: Money;
}

export interface AgentList {
  items: AgentListItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface AgentListQuery {
  page: number;
  pageSize: number;
  search: string;
  status: AgentStatus | "ALL";
  sort: AgentSort;
  order: SortOrder;
}

interface CountAndValue {
  count: number;
  value: Money;
}

export interface AgentDetail extends AgentBase {
  mustChangePassword: boolean;
  stats: {
    activeClients: number;
    activeDeals: number;
    wonThisMonth: CountAndValue;
    wonThisYear: CountAndValue;
    pendingCommissions: CountAndValue;
  };
}

export interface OpenRecords {
  clients: number;
  owners: number;
  properties: number;
  deals: number;
}

export interface AgentInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  licenseNumber: string | null;
  saleCommissionRate: number;
  rentalCommissionRate: number;
}

/** The fields an admin edits, present on list rows and details alike. */
export type AgentProfile = Pick<
  AgentBase,
  | "id"
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "licenseNumber"
  | "saleCommissionRate"
  | "rentalCommissionRate"
>;

/** Fields shared by every agent shape, for naming one in the UI. */
export type AgentSummary = Pick<
  AgentBase,
  "id" | "firstName" | "lastName" | "status" | "lastLoginAt"
>;

export function agentName(agent: { firstName: string; lastName: string }) {
  return `${agent.firstName} ${agent.lastName}`;
}
