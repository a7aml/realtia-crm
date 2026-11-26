import type { SortOrder } from "@/components/list/sort-header";
import type { Money } from "@/lib/format";
import type { PropertyStatus } from "@/lib/status-colors";

// Mirrors the API's properties contract (apps/api/src/modules/properties/dto).
export type ListingType = "SALE" | "RENT";
export type PropertyType =
  | "APARTMENT"
  | "CONDO"
  | "HOUSE"
  | "TOWNHOUSE"
  | "VILLA"
  | "STUDIO"
  | "COMMERCIAL"
  | "LAND"
  | "OTHER";
export type PropertySort = "createdAt" | "price";
export type ListingScope = "mine" | "all";

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  SALE: "For sale",
  RENT: "For rent",
};

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  APARTMENT: "Apartment",
  CONDO: "Condo",
  HOUSE: "House",
  TOWNHOUSE: "Townhouse",
  VILLA: "Villa",
  STUDIO: "Studio",
  COMMERCIAL: "Commercial",
  LAND: "Land",
  OTHER: "Other",
};

/** Signed, resized delivery URLs (never the original file). */
export interface ImageUrls {
  thumbnail: string;
  medium: string;
  large: string;
}

export interface PropertyAgent {
  /** The agent's user id. */
  id: string;
  firstName: string;
  lastName: string;
}

interface PropertyBase {
  id: string;
  title: string;
  status: PropertyStatus;
  listingType: ListingType;
  propertyType: PropertyType;
  /** Rent: per month. */
  price: Money;
  city: string;
  district: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  agent: PropertyAgent | null;
  isMine: boolean;
  createdAt: string;
}

export interface PropertyListItem extends PropertyBase {
  cover: ImageUrls | null;
}

export interface PropertyList {
  items: PropertyListItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface PropertyListQuery {
  page: number;
  pageSize: number;
  search: string;
  status: PropertyStatus | "ALL";
  listingType: ListingType | "ALL";
  propertyType: PropertyType | "ALL";
  minPrice: string;
  maxPrice: string;
  district: string;
  minBedrooms: string;
  listing: ListingScope;
  /** Admin only: "ALL" or an agent's user id. */
  agentId: string;
  sort: PropertySort;
  order: SortOrder;
}

export interface PropertyPhoto {
  id: string;
  sortOrder: number;
  isCover: boolean;
  urls: ImageUrls;
}

export interface PropertyOwner {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
}

export interface PropertyDetail extends PropertyBase {
  description: string | null;
  addressLine: string;
  postalCode: string | null;
  country: string;
  latitude: string | null;
  longitude: string | null;
  yearBuilt: number | null;
  features: string[];
  publishedAt: string | null;
  updatedAt: string;
  /** Null on another agent's shared listing. */
  owner: PropertyOwner | null;
  photos: PropertyPhoto[];
  /** Statuses the signed-in agent may move it to; empty when read only. */
  nextStatuses: PropertyStatus[];
}

export interface PropertyInput {
  ownerId: string;
  title: string;
  description: string | null;
  listingType: ListingType;
  propertyType: PropertyType;
  price: string;
  currency: string;
  addressLine: string;
  city: string;
  district: string | null;
  postalCode: string | null;
  country: string;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  yearBuilt: number | null;
  features: string[];
}

export interface UploadTicket {
  uploadUrl: string;
  storageKey: string;
  fields: Record<string, string>;
  expiresAt: number;
}

/** Agents work on their own listings; admins only read (properties.md §1). */
export type PropertiesMode = "agent" | "admin";

export const PROPERTIES_BASE_PATH: Record<PropertiesMode, string> = {
  agent: "/properties",
  admin: "/admin/properties",
};

/** SOLD and RENTED listings are read-only. */
export function isClosed(status: PropertyStatus): boolean {
  return status === "SOLD" || status === "RENTED";
}
