import type { ClientPreferences } from "@/features/clients/types";
import type {
  ImageUrls,
  ListingType,
  PropertyType,
} from "@/features/properties/types";
import type { Money } from "@/lib/format";

/** A listing as anyone may see it: no owner, no unit (client-portal.md §2). */
export interface ListingCard {
  id: string;
  title: string;
  listingType: ListingType;
  propertyType: PropertyType;
  available: boolean;
  price: Money;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  district: string | null;
  city: string;
  street: string;
  cover: ImageUrls | null;
  agent: { name: string; avatarUrl: string | null } | null;
}

export interface ListingDetail extends ListingCard {
  description: string | null;
  features: string[];
  yearBuilt: number | null;
  photos: ImageUrls[];
}

export interface ListingPage {
  items: ListingCard[];
  page: number;
  pageSize: number;
  total: number;
}

export type ListingSort = "newest" | "price-asc" | "price-desc";

export interface ListingQuery {
  page: number;
  listingType: ListingType | "ALL";
  propertyType: PropertyType | "ALL";
  minPrice: string;
  maxPrice: string;
  minBedrooms: string;
  district: string;
  sort: ListingSort;
}

export interface SavedListing extends ListingCard {
  savedAt: string;
}

export interface PortalAgent {
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
}

export interface PortalMe {
  clientId: string;
  firstName: string;
  lastName: string;
  agent: PortalAgent | null;
}

export interface ClientViewing {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  status: "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  cancelReason: string | null;
  propertyId: string;
  propertyTitle: string;
  propertyDistrict: string | null;
  agentName: string;
  canCancel: boolean;
}

export interface PortalHome {
  me: PortalMe;
  nextViewings: ClientViewing[];
  deals: {
    id: string;
    stage: string;
    propertyId: string;
    propertyTitle: string;
  }[];
  unreadMessages: number;
  savedCount: number;
  matches: ListingCard[];
  hasPreferences: boolean;
}

export interface PortalPreferences {
  preferences: ClientPreferences | null;
}

/** The client's own pages (paths kept clear of the agent app's). */
export const PORTAL_PATHS = {
  home: "/portal",
  saved: "/portal/saved",
  viewings: "/portal/viewings",
  preferences: "/portal/preferences",
  listings: "/listings",
  messages: "/messages",
  account: "/account",
} as const;
