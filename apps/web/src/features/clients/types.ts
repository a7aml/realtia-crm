import type { SortOrder } from "@/components/list/sort-header";
import type { ListingType, PropertyType } from "@/features/properties/types";
import type { ClientStatus } from "@/lib/status-colors";

// Mirrors the API's clients contract (apps/api/src/modules/clients/dto).
export type ClientIntent = "BUY" | "RENT" | "BOTH";
export type ClientSort = "name" | "createdAt";

export const INTENT_LABELS: Record<ClientIntent, string> = {
  BUY: "Buying",
  RENT: "Renting",
  BOTH: "Buying or renting",
};

export interface ClientAgent {
  /** The agent's user id. */
  id: string;
  firstName: string;
  lastName: string;
}

interface ClientBase {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  /** E.164, e.g. "+6591234567". */
  phone: string | null;
  intent: ClientIntent;
  status: ClientStatus;
  agent: ClientAgent | null;
  createdAt: string;
}

export interface ClientListItem extends ClientBase {
  leadSourceName: string | null;
}

export interface ClientList {
  items: ClientListItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ClientListQuery {
  page: number;
  pageSize: number;
  search: string;
  status: ClientStatus | "ALL";
  intent: ClientIntent | "ALL";
  leadSourceId: string;
  /** Admin only: "ALL" or an agent's user id. */
  agentId: string;
  sort: ClientSort;
  order: SortOrder;
}

export interface ClientPreferences {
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

export interface ClientDetail extends ClientBase {
  lostReason: string | null;
  notes: string | null;
  leadSource: { id: string; name: string } | null;
  hasPortalAccount: boolean;
  preferences: ClientPreferences | null;
  /** Statuses the signed-in agent may move the client to; empty if read only. */
  nextStatuses: ClientStatus[];
  updatedAt: string;
}

export interface ClientInput {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  intent: ClientIntent;
  leadSourceId: string;
  notes: string | null;
}

export interface LeadSource {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  /** "Other": always available. */
  isSystem: boolean;
}

/** Agents work on their own clients; admins only read (clients.md §1). */
export type ClientsMode = "agent" | "admin";

export const CLIENTS_BASE_PATH: Record<ClientsMode, string> = {
  agent: "/clients",
  admin: "/admin/clients",
};

export function clientName(client: { firstName: string; lastName: string }) {
  return `${client.firstName} ${client.lastName}`;
}
