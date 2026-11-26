import { ForbiddenException } from '@nestjs/common';
import { PropertyStatus } from '../../generated/prisma/client.js';
import type { ErrorDetail } from '../../common/exceptions/error-response.interface.js';
import type { RecordScope } from '../access/record-scope.js';
import { propertyErrors } from './properties.errors.js';
import {
  MAX_PHOTOS_PER_PROPERTY,
  type PropertyImageRecord,
  type PropertyRecord,
} from './properties.types.js';
import {
  canTransition,
  isClosed,
  SHARED_STATUSES,
} from './property-status.machine.js';

/**
 * Access and data rules for properties (docs/business/properties.md).
 * Reading is scoped in the repositories; this file holds the write rules.
 */
export const propertiesPolicy = {
  /** Only agents write, as themselves (admins get 403 from @Roles first). */
  writerAgentId(scope: RecordScope): string {
    if (scope.kind !== 'agent') throw new ForbiddenException();
    return scope.agentProfileId;
  },

  /** Admins and the listing agent see the owner; nobody else (§1). */
  canSeeOwner(scope: RecordScope, property: PropertyRecord): boolean {
    return (
      scope.kind === 'agency' ||
      property.agentProfileId === scope.agentProfileId
    );
  },

  /** SOLD and RENTED listings are read-only (decision 2026-11-26). */
  assertEditable(status: PropertyStatus): void {
    if (isClosed(status)) throw propertyErrors.readOnly();
  },

  /** §3: only the allowed moves; never SOLD/RENTED by hand. */
  assertTransition(property: PropertyRecord, to: PropertyStatus): void {
    const isManualClose =
      to === PropertyStatus.SOLD || to === PropertyStatus.RENTED;
    if (
      isManualClose ||
      !canTransition(property.status, to, property.listingType)
    ) {
      throw propertyErrors.invalidTransition(property.status, to);
    }
    if (to === PropertyStatus.AVAILABLE) {
      const missing = publishProblems(property);
      if (missing.length > 0) throw propertyErrors.notPublishable(missing);
    }
  },

  /**
   * Listings other agents can see (AVAILABLE, RESERVED, UNDER_OFFER) keep
   * meeting the publish rules after an edit (§3).
   */
  assertStillPublishable(property: PropertyRecord): void {
    if (!SHARED_STATUSES.includes(property.status)) return;
    const missing = publishProblems(property);
    if (missing.length > 0) throw propertyErrors.notPublishable(missing);
  },

  /** §4: only drafts without viewings. */
  assertCanDelete(status: PropertyStatus, viewingCount: number): void {
    if (status !== PropertyStatus.DRAFT || viewingCount > 0) {
      throw propertyErrors.cannotDelete();
    }
  },

  /** storage.md §2: at most 20 photos. */
  assertCanAddPhoto(photoCount: number): void {
    if (photoCount >= MAX_PHOTOS_PER_PROPERTY)
      throw propertyErrors.photoLimit();
  },

  /** A listing that is not a draft keeps at least one photo (decision). */
  assertCanRemovePhoto(status: PropertyStatus, photoCount: number): void {
    if (status !== PropertyStatus.DRAFT && photoCount <= 1) {
      throw propertyErrors.photoRequired();
    }
  },

  /** A reorder lists every photo of the listing exactly once. */
  assertCompleteOrder(
    images: PropertyImageRecord[],
    orderedIds: string[],
  ): void {
    const current = new Set(images.map((image) => image.id));
    const isComplete =
      orderedIds.length === current.size &&
      new Set(orderedIds).size === orderedIds.length &&
      orderedIds.every((id) => current.has(id));
    if (!isComplete) throw propertyErrors.photoOrderInvalid();
  },
};

/** §3: going AVAILABLE needs a price, an address, a district and a cover photo. */
export function publishProblems(property: PropertyRecord): ErrorDetail[] {
  const problems: ErrorDetail[] = [];
  if (!(Number(property.price) > 0)) {
    problems.push({ field: 'price', message: 'Enter a price.' });
  }
  if (!property.addressLine.trim()) {
    problems.push({ field: 'addressLine', message: 'Enter the address.' });
  }
  if (!property.district?.trim()) {
    problems.push({ field: 'district', message: 'Enter the district.' });
  }
  if (property.images.length === 0) {
    problems.push({ field: 'photos', message: 'Add at least one photo.' });
  } else if (!property.images.some((image) => image.isCover)) {
    problems.push({ field: 'photos', message: 'Choose a cover photo.' });
  }
  return problems;
}
