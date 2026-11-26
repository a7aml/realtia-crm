import type { PropertyStatus } from '../../generated/prisma/client.js';
import type { RecordScope } from '../access/record-scope.js';
import type { AuditSnapshot } from '../audit/audit.service.js';
import type {
  PropertyAgentDto,
  PropertyDetailDto,
  PropertyListItemDto,
} from './dto/property-responses.dto.js';
import type { PropertyImageUrls } from './property-image-urls.js';
import type {
  PropertyAgentRow,
  PropertyListRow,
  PropertyRecord,
} from './properties.types.js';

function toAgent(row: PropertyAgentRow): PropertyAgentDto | null {
  if (!row.agentId) return null;
  return {
    id: row.agentId,
    firstName: row.agentFirstName ?? '',
    lastName: row.agentLastName ?? '',
  };
}

function isMine(scope: RecordScope, row: PropertyAgentRow): boolean {
  return scope.kind === 'agent' && row.agentProfileId === scope.agentProfileId;
}

export function toListItem(
  row: PropertyListRow,
  scope: RecordScope,
  urls: PropertyImageUrls,
): PropertyListItemDto {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    listingType: row.listingType,
    propertyType: row.propertyType,
    price: { amount: row.price, currency: row.currency },
    city: row.city,
    district: row.district,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    sizeSqm: row.sizeSqm,
    agent: toAgent(row),
    isMine: isMine(scope, row),
    createdAt: row.createdAt.toISOString(),
    cover:
      row.coverKey && row.coverUrl
        ? urls.for(row.coverKey, row.coverUrl)
        : null,
  };
}

interface DetailOptions {
  scope: RecordScope;
  urls: PropertyImageUrls;
  /** False for another agent's shared listing (properties.md §1). */
  showOwner: boolean;
  nextStatuses: PropertyStatus[];
}

export function toDetail(
  property: PropertyRecord,
  options: DetailOptions,
): PropertyDetailDto {
  return {
    id: property.id,
    title: property.title,
    description: property.description,
    status: property.status,
    listingType: property.listingType,
    propertyType: property.propertyType,
    price: { amount: property.price, currency: property.currency },
    addressLine: property.addressLine,
    city: property.city,
    district: property.district,
    postalCode: property.postalCode,
    country: property.country,
    latitude: property.latitude,
    longitude: property.longitude,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    sizeSqm: property.sizeSqm,
    yearBuilt: property.yearBuilt,
    features: property.features,
    agent: toAgent(property),
    isMine: isMine(options.scope, property),
    publishedAt: property.publishedAt?.toISOString() ?? null,
    createdAt: property.createdAt.toISOString(),
    updatedAt: property.updatedAt.toISOString(),
    owner: options.showOwner ? property.owner : null,
    photos: property.images.map((image) => ({
      id: image.id,
      sortOrder: image.sortOrder,
      isCover: image.isCover,
      urls: options.urls.for(image.storageKey, image.url),
    })),
    nextStatuses: options.nextStatuses,
  };
}

/** What the audit log keeps of a listing (description left out: free text). */
export function toAuditSnapshot(property: PropertyRecord): AuditSnapshot {
  return {
    title: property.title,
    status: property.status,
    listingType: property.listingType,
    propertyType: property.propertyType,
    price: property.price,
    currency: property.currency,
    addressLine: property.addressLine,
    district: property.district,
    ownerId: property.ownerId,
    photoCount: property.images.length,
    coverPhotoId: property.images.find((image) => image.isCover)?.id ?? null,
  };
}
