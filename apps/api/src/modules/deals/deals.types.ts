import type {
  ClientStatus,
  ContractStatus,
  ContractType,
  DealLostReason,
  DealStage,
  ListingType,
  OfferParty,
  OfferStatus,
  PropertyStatus,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import type { RecordScope } from '../access/record-scope.js';

/** A deal with the names around it, as one query reads it. Money as text. */
export interface DealRow {
  id: string;
  stage: DealStage;
  dealType: ListingType;
  expectedValue: string | null;
  finalValue: string | null;
  currency: string;
  version: number;
  lostReason: DealLostReason | null;
  lostNote: string | null;
  lostAtStage: DealStage | null;
  stageChangedAt: Date;
  closedAt: Date | null;
  createdAt: Date;
  /** The deal agent's profile id (access only). */
  agentProfileId: string;
  agentId: string;
  agentFirstName: string;
  agentLastName: string;
  clientId: string;
  clientFirstName: string;
  clientLastName: string;
  clientEmail: string | null;
  clientPhone: string | null;
  clientStatus: ClientStatus;
  propertyId: string;
  propertyTitle: string;
  propertyDistrict: string | null;
  propertyStatus: PropertyStatus;
  /** The listing agent's profile id (access only). */
  propertyAgentProfileId: string | null;
  /** Title of the deal's earliest open task (agent-dashboard.md §4). */
  nextStep: string | null;
  /** What the forward requirements look at (DealFacts). */
  offerCount: number;
  hasCounterOrPending: boolean;
  hasAcceptedOffer: boolean;
  contractStatus: ContractStatus | null;
}

/** How the viewer relates to a deal (deals.md §1). */
export type DealAccess = 'deal-agent' | 'listing-agent' | 'admin';

/** "mine": the agent's own deals; "listings": others' deals on their listings. */
export const DEAL_VIEWS = ['mine', 'listings'] as const;
export type DealView = (typeof DEAL_VIEWS)[number];

export interface DealFilters {
  scope: RecordScope;
  view: DealView;
  stage?: DealStage;
  dealType?: ListingType;
  propertyId?: string;
  clientId?: string;
  minValue?: string;
  maxValue?: string;
  /** Created at or after. */
  from?: Date;
  /** Created before. */
  to?: Date;
  /** Admin filter only (the agent's user id). */
  agentId?: string;
  /** Matches the client name or the listing title. */
  search?: string;
}

export interface DealListQuery extends DealFilters {
  page: number;
  pageSize: number;
}

/** A column of the board: every deal counts, only the first few are loaded. */
export interface StageTotalRow {
  stage: DealStage;
  count: number;
  /** Sum in the agency currency (decimal string). */
  total: string;
}

/** The locked core of a deal, for writes. */
export interface DealCore {
  id: string;
  stage: DealStage;
  version: number;
  agentProfileId: string;
  clientId: string;
  propertyId: string;
  dealType: ListingType;
  lostAtStage: DealStage | null;
  currency: string;
}

export interface NewDeal {
  agentId: string;
  clientId: string;
  propertyId: string;
  dealType: ListingType;
  stage: DealStage;
  expectedValue: string;
  currency: string;
}

export interface StageChange {
  stage: DealStage;
  from: DealStage;
  note: string | null;
  changedById: string | null;
  lostReason?: DealLostReason | null;
  lostNote?: string | null;
  lostAtStage?: DealStage | null;
  closedAt?: Date | null;
  finalValue?: string | null;
}

export interface DealViewingRow {
  id: string;
  scheduledAt: Date;
  status: ViewingStatus;
  feedback: string | null;
  rating: number | null;
}

export interface DealOfferRow {
  id: string;
  parentOfferId: string | null;
  madeBy: OfferParty;
  amount: string;
  currency: string;
  status: OfferStatus;
  conditions: string | null;
  note: string | null;
  expiresAt: Date | null;
  respondedAt: Date | null;
  createdAt: Date;
}

export interface DealContractRow {
  id: string;
  type: ContractType;
  status: ContractStatus;
  price: string;
  currency: string;
  startDate: Date;
  endDate: Date | null;
  signedAt: Date | null;
  deposit: string | null;
  terms: string | null;
  terminationReason: string | null;
  document: {
    fileName: string;
    sizeBytes: number;
    uploadedAt: Date;
  } | null;
}

export interface DealCommissionRow {
  id: string;
  amount: string;
  currency: string;
  rate: string | null;
  basis: string | null;
  status: string;
}

export interface DealHistoryRow {
  id: string;
  fromStage: DealStage | null;
  toStage: DealStage;
  note: string | null;
  changedAt: Date;
  changedById: string | null;
  changedByFirstName: string | null;
  changedByLastName: string | null;
}

export interface DealDetailParts {
  viewings: DealViewingRow[];
  offers: DealOfferRow[];
  contract: DealContractRow | null;
  commission: DealCommissionRow | null;
  history: DealHistoryRow[];
}
