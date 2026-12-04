import type { DocumentType } from "@/features/documents/types";
import type {
  ClientContract,
  ClientOffer,
  PortalAgent,
} from "@/features/portal/types";
import type {
  ImageUrls,
  ListingType,
  PropertyType,
} from "@/features/properties/types";
import type { Money } from "@/lib/format";
import type { PropertyStatus } from "@/lib/status-colors";

/** The owner's own pages (owner-portal.md §2); clients use /portal. */
export const OWNER_PATHS = {
  home: "/owner",
  properties: "/owner/properties",
  viewings: "/owner/viewings",
  documents: "/owner/documents",
  notifications: "/owner/notifications",
  messages: "/messages",
  account: "/account",
} as const;

export interface OwnerMe {
  ownerId: string;
  firstName: string;
  lastName: string;
  agent: PortalAgent | null;
}

export interface OwnerPropertyCard {
  id: string;
  title: string;
  listingType: ListingType;
  propertyType: PropertyType;
  status: PropertyStatus;
  price: Money;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  addressLine: string;
  district: string | null;
  city: string;
  cover: ImageUrls | null;
  upcomingViewings: number;
  openDeals: number;
}

export interface OwnerViewing {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  status: "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  propertyId: string;
  propertyTitle: string;
  agentName: string;
}

/** A deal on their property: the other side is only "a buyer" or "a tenant". */
export interface OwnerDeal {
  id: string;
  dealType: ListingType;
  stage: string;
  createdAt: string;
  offers: ClientOffer[];
  contract: ClientContract | null;
}

export interface OwnerProperty extends OwnerPropertyCard {
  description: string | null;
  postalCode: string | null;
  yearBuilt: number | null;
  photos: ImageUrls[];
  agent: PortalAgent | null;
  viewings: OwnerViewing[];
  deals: OwnerDeal[];
}

export interface OwnerHome {
  me: OwnerMe;
  properties: OwnerPropertyCard[];
  nextViewings: OwnerViewing[];
  pendingOffers: {
    dealId: string;
    propertyId: string;
    propertyTitle: string;
    madeBy: "CLIENT" | "OWNER";
    dealType: ListingType;
    amount: Money;
    expiresAt: string | null;
  }[];
  endingContracts: {
    propertyId: string;
    propertyTitle: string;
    endDate: string;
  }[];
  unreadMessages: number;
}

export interface OwnerDocument {
  id: string;
  type: DocumentType;
  fileName: string;
  format: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: string;
  byYou: boolean;
  contractFile: boolean;
  propertyId: string | null;
  propertyTitle: string | null;
}

/** What an owner may upload (owner-portal.md decisions). */
export const OWNER_UPLOAD_TYPES = [
  "IDENTITY",
  "TITLE_DEED",
  "FLOOR_PLAN",
  "FINANCIAL",
  "OTHER",
] as const satisfies readonly DocumentType[];

/** "a buyer" on a sale, "a tenant" on a rental (decision 2). */
export const partyName = (dealType: ListingType) =>
  dealType === "RENT" ? "tenant" : "buyer";
