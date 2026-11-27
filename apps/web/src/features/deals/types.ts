import type { Money } from "@/lib/format";
import type {
  ClientStatus,
  CommissionStatus,
  ContractStatus,
  DealStage,
  OfferStatus,
  PropertyStatus,
  ViewingStatus,
} from "@/lib/status-colors";

/** The API's shapes (apps/api/src/modules/deals/dto/deal-responses.dto.ts). */
export type DealsMode = "agent" | "admin";
export type DealType = "SALE" | "RENT";
export type DealAccess = "deal-agent" | "listing-agent" | "admin";
/** Agents: their own deals, or other agents' deals on their listings. */
export type DealView = "mine" | "listings";

export const DEALS_BASE_PATH: Record<DealsMode, string> = {
  agent: "/deals",
  admin: "/admin/deals",
};

export const OPEN_STAGES: DealStage[] = [
  "NEW",
  "VIEWING",
  "OFFER",
  "NEGOTIATION",
  "CONTRACT",
];

export const DEAL_TYPE_LABELS: Record<DealType, string> = {
  SALE: "Sale",
  RENT: "Rent",
};

export type LostReason =
  | "PRICE"
  | "CHOSE_OTHER_PROPERTY"
  | "FINANCING"
  | "UNRESPONSIVE"
  | "OWNER_WITHDREW"
  | "PROPERTY_UNAVAILABLE"
  | "OTHER";

export const LOST_REASON_LABELS: Record<LostReason, string> = {
  PRICE: "Price",
  CHOSE_OTHER_PROPERTY: "Chose another property",
  FINANCING: "Financing",
  UNRESPONSIVE: "Stopped responding",
  OWNER_WITHDREW: "Owner withdrew",
  PROPERTY_UNAVAILABLE: "Property no longer available",
  OTHER: "Other",
};

/** Why the next stage is blocked (deals.md §3). */
export const REQUIREMENT_LABELS: Record<string, string> = {
  OFFER_NEEDED: "Needs an offer",
  COUNTER_OR_PENDING_NEEDED: "Needs a counter or pending offer",
  ACCEPTED_OFFER_NEEDED: "Needs an accepted offer",
  CONTRACT_SIGNATURE_NEEDED: "Won only when the contract is signed",
};

export interface PersonRef {
  id: string;
  firstName: string;
  lastName: string;
}

export interface DealMoves {
  forward: DealStage | null;
  forwardBlockedBy: string | null;
  back: DealStage | null;
  canLose: boolean;
  canReopen: boolean;
  canEdit: boolean;
}

export interface DealCard {
  id: string;
  stage: DealStage;
  dealType: DealType;
  version: number;
  value: Money | null;
  stageChangedAt: string;
  createdAt: string;
  closedAt: string | null;
  lostReason: LostReason | null;
  client: PersonRef;
  property: {
    id: string;
    title: string;
    district: string | null;
    status: PropertyStatus;
  };
  agent: PersonRef;
  nextStep: string | null;
  access: DealAccess;
  moves: DealMoves;
}

export interface BoardColumn {
  stage: DealStage;
  count: number;
  total: Money;
  deals: DealCard[];
}

export interface DealBoard {
  columns: BoardColumn[];
}

export interface DealList {
  items: DealCard[];
  page: number;
  pageSize: number;
  total: number;
}

export interface DealOffer {
  id: string;
  parentOfferId: string | null;
  madeBy: "CLIENT" | "OWNER";
  amount: Money;
  status: OfferStatus;
  conditions: string | null;
  note: string | null;
  expiresAt: string | null;
  respondedAt: string | null;
  createdAt: string;
}

export interface DealDetail extends DealCard {
  expectedValue: Money | null;
  finalValue: Money | null;
  lostNote: string | null;
  lostAtStage: DealStage | null;
  client: PersonRef & {
    email: string | null;
    phone: string | null;
    status: ClientStatus;
  };
  viewings: {
    id: string;
    scheduledAt: string;
    status: ViewingStatus;
    rating: number | null;
    feedback: string | null;
  }[];
  offers: DealOffer[];
  contract: {
    id: string;
    type: "SALE" | "RENTAL";
    status: ContractStatus;
    price: Money;
    startDate: string;
    endDate: string | null;
    signedAt: string | null;
    deposit: Money | null;
    terms: string | null;
    terminationReason: string | null;
    document: {
      fileName: string;
      sizeBytes: number;
      uploadedAt: string;
    } | null;
    nextStatuses: ContractStatus[];
    canEdit: boolean;
    canUpload: boolean;
    canDownload: boolean;
  } | null;
  commission: {
    id: string;
    amount: Money;
    rate: string | null;
    status: CommissionStatus;
  } | null;
  history: {
    id: string;
    fromStage: DealStage | null;
    toStage: DealStage;
    note: string | null;
    changedAt: string;
    changedBy: PersonRef | null;
  }[];
}

/** Board and list filters ("" and "ALL" mean no filter). */
export interface DealFilters {
  view: DealView;
  search: string;
  dealType: DealType | "ALL";
  propertyId: string;
  clientId: string;
  minValue: string;
  maxValue: string;
  /** yyyy-mm-dd, created from (inclusive). */
  from: string;
  /** yyyy-mm-dd, created up to (inclusive). */
  to: string;
  agentId: string;
}

export interface DealListQuery extends DealFilters {
  stage: DealStage | "ALL";
  page: number;
  pageSize: number;
}

export interface DealInput {
  clientId: string;
  propertyId: string;
  dealType: DealType;
  expectedValue?: string;
}

export type MoveRequest =
  | { kind: "forward"; to: DealStage }
  | { kind: "back"; to: DealStage; note: string };

export const personName = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`;
