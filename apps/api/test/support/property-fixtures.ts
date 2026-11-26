import {
  ListingType,
  PropertyStatus,
  PropertyType,
} from '../../src/generated/prisma/client.js';
import type {
  PropertyImageRecord,
  PropertyRecord,
} from '../../src/modules/properties/properties.types.js';

const S = PropertyStatus;

/** Unit-test fixtures for listings: a complete draft with one cover photo. */
export const image = (id: string, isCover = false): PropertyImageRecord => ({
  id,
  storageKey: `realtia/test/properties/p/${id}`,
  url: 'https://example.com/x',
  sortOrder: 0,
  isCover,
});

export const property = (
  overrides: Partial<PropertyRecord> = {},
): PropertyRecord => ({
  id: 'p1',
  ownerId: 'o1',
  owner: {
    id: 'o1',
    firstName: 'Wei',
    lastName: 'Tan',
    email: null,
    phone: '+6591234567',
  },
  title: 'Orchard condo',
  description: null,
  listingType: ListingType.SALE,
  propertyType: PropertyType.CONDO,
  status: S.DRAFT,
  price: '1500000.00',
  currency: 'SGD',
  addressLine: '1 Orchard Road',
  city: 'Singapore',
  district: 'Orchard',
  postalCode: null,
  country: 'SG',
  latitude: null,
  longitude: null,
  bedrooms: 3,
  bathrooms: 2,
  sizeSqm: '110.00',
  yearBuilt: null,
  features: [],
  publishedAt: null,
  createdAt: new Date('2026-11-01T00:00:00Z'),
  updatedAt: new Date('2026-11-01T00:00:00Z'),
  images: [image('i1', true)],
  agentProfileId: 'profile-1',
  agentId: 'user-1',
  agentFirstName: 'Sarah',
  agentLastName: 'Lim',
  ...overrides,
});
