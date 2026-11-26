import type { SortOrder } from "@/components/list/sort-header";
import type { Money } from "@/lib/format";
import type { PropertyStatus } from "@/lib/status-colors";

// Mirrors the API's owners contract (apps/api/src/modules/owners/dto).
export type OwnerType = "SELLER" | "LANDLORD" | "BOTH";
export type OwnerSort = "name" | "createdAt";

export const OWNER_TYPE_LABELS: Record<OwnerType, string> = {
  SELLER: "Seller",
  LANDLORD: "Landlord",
  BOTH: "Seller and landlord",
};

export interface OwnerAgent {
  /** The agent's user id (the id used on the agents pages). */
  id: string;
  firstName: string;
  lastName: string;
}

interface OwnerBase {
  id: string;
  type: OwnerType;
  firstName: string;
  lastName: string;
  email: string | null;
  /** E.164, e.g. "+6591234567". */
  phone: string | null;
  agent: OwnerAgent | null;
  createdAt: string;
}

export interface OwnerListItem extends OwnerBase {
  propertyCount: number;
}

export interface OwnerList {
  items: OwnerListItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface OwnerListQuery {
  page: number;
  pageSize: number;
  search: string;
  type: OwnerType | "ALL";
  /** Admin only: "ALL" or an agent's user id. */
  agentId: string;
  sort: OwnerSort;
  order: SortOrder;
}

export interface OwnerProperty {
  id: string;
  title: string;
  status: PropertyStatus;
  listingType: "SALE" | "RENT";
  price: Money;
}

export interface OwnerDetail extends OwnerBase {
  notes: string | null;
  updatedAt: string;
  properties: OwnerProperty[];
}

export interface OwnerInput {
  type: OwnerType;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
}

/** Fields the form edits, present on list rows and details alike. */
export type OwnerFormSource = Pick<
  OwnerBase,
  "id" | "type" | "firstName" | "lastName" | "email" | "phone"
> & { notes?: string | null };

/**
 * Agents work on their own owners; admins see every owner and change
 * nothing (docs/business/owners.md §1).
 */
export type OwnersMode = "agent" | "admin";

export const OWNERS_BASE_PATH: Record<OwnersMode, string> = {
  agent: "/owners",
  admin: "/admin/owners",
};

export function ownerName(owner: { firstName: string; lastName: string }) {
  return `${owner.firstName} ${owner.lastName}`;
}
