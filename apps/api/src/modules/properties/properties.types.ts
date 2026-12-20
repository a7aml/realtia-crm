import type {
  ListingType,
  PropertyStatus,
  PropertyType,
} from '../../generated/prisma/client.js';
import type { SortOrder } from '../../common/pagination/pagination-query.dto.js';
import type { RecordScope } from '../access/record-scope.js';

/** storage.md §2. */
export const MAX_PHOTOS_PER_PROPERTY = 20;

/** Seed photos are static files in the web app, never in Cloudinary. */
export { DEMO_STORAGE_PREFIX } from '../../common/storage/storage.constants.js';

export type PropertySort = 'createdAt' | 'price';

/** "mine": the agent's own listings; "all": own plus shared listings. */
export type ListingScope = 'mine' | 'all';

export interface PropertyAgentRow {
  /** Agent profile id: used for access checks only. */
  agentProfileId: string | null;
  /** The agent's user id: the id the API shows. */
  agentId: string | null;
  agentFirstName: string | null;
  agentLastName: string | null;
}

export interface PropertyImageRecord {
  id: string;
  storageKey: string;
  url: string;
  sortOrder: number;
  isCover: boolean;
}

export interface PropertyOwnerRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
}

/** Field values as stored; decimals as strings (never floats). */
export interface PropertyFieldValues {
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
  latitude: string | null;
  longitude: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  yearBuilt: number | null;
  features: string[];
}

export interface PropertyRecord extends PropertyFieldValues, PropertyAgentRow {
  id: string;
  ownerId: string;
  owner: PropertyOwnerRecord;
  status: PropertyStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  images: PropertyImageRecord[];
}

export interface PropertyListRow extends PropertyAgentRow {
  id: string;
  title: string;
  status: PropertyStatus;
  listingType: ListingType;
  propertyType: PropertyType;
  price: string;
  currency: string;
  city: string;
  district: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  createdAt: Date;
  coverKey: string | null;
  coverUrl: string | null;
}

export interface PropertyListQuery {
  scope: RecordScope;
  listing: ListingScope;
  page: number;
  pageSize: number;
  sort: PropertySort;
  order: SortOrder;
  search?: string;
  status?: PropertyStatus;
  listingType?: ListingType;
  propertyType?: PropertyType;
  minPrice?: string;
  maxPrice?: string;
  district?: string;
  minBedrooms?: number;
  /** Admin filter only (the agent's user id). */
  agentId?: string;
}

export interface NewProperty extends PropertyFieldValues {
  ownerId: string;
  agentId: string;
}

/** A listing as a viewing sees it: locked for the booking transaction. */
export interface ViewableProperty {
  id: string;
  title: string;
  status: PropertyStatus;
  listingType: ListingType;
  /** Decimal string. */
  price: string;
  currency: string;
  /** The listing agent's profile id. */
  agentProfileId: string | null;
}

export interface NewPropertyImage {
  propertyId: string;
  storageKey: string;
  url: string;
  sortOrder: number;
  isCover: boolean;
}
