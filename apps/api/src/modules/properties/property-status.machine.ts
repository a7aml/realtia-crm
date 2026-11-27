import { ListingType, PropertyStatus } from '../../generated/prisma/client.js';

const { DRAFT, AVAILABLE, RESERVED, UNDER_OFFER, SOLD, RENTED, WITHDRAWN } =
  PropertyStatus;

/**
 * Every allowed status change (properties.md §3), in one place:
 *   DRAFT → AVAILABLE → RESERVED → UNDER_OFFER → SOLD (sale) / RENTED (rent)
 *   any active status → WITHDRAWN; WITHDRAWN → DRAFT (relist)
 */
const TRANSITIONS: Readonly<Record<PropertyStatus, readonly PropertyStatus[]>> =
  {
    [DRAFT]: [AVAILABLE],
    [AVAILABLE]: [RESERVED, WITHDRAWN],
    [RESERVED]: [UNDER_OFFER, WITHDRAWN],
    [UNDER_OFFER]: [SOLD, RENTED, WITHDRAWN],
    [SOLD]: [],
    [RENTED]: [],
    [WITHDRAWN]: [DRAFT],
  };

/** The closing status that matches the listing type. */
const CLOSING_STATUS: Record<ListingType, PropertyStatus> = {
  [ListingType.SALE]: SOLD,
  [ListingType.RENT]: RENTED,
};

/** Set by the Deals module later; agents never set them by hand (§3). */
const CLOSING_STATUSES = new Set<PropertyStatus>([SOLD, RENTED]);

/**
 * Moves only the Deals module makes (deals.md §4): an accepted offer puts
 * the listing under offer, a lost deal frees it, a won deal closes it.
 */
const DEAL_TRANSITIONS: Readonly<
  Partial<Record<PropertyStatus, readonly PropertyStatus[]>>
> = {
  [AVAILABLE]: [UNDER_OFFER, SOLD, RENTED],
  [RESERVED]: [UNDER_OFFER, SOLD, RENTED],
  [UNDER_OFFER]: [AVAILABLE, SOLD, RENTED],
};

export function canDealTransition(
  from: PropertyStatus,
  to: PropertyStatus,
  listingType: ListingType,
): boolean {
  if (CLOSING_STATUSES.has(to) && CLOSING_STATUS[listingType] !== to) {
    return false;
  }
  return DEAL_TRANSITIONS[from]?.includes(to) ?? false;
}

/** The status a won deal gives the listing (deals.md §4). */
export function closingStatusFor(listingType: ListingType): PropertyStatus {
  return CLOSING_STATUS[listingType];
}

/** Other agents may view these and book viewings on them (§1). */
export const SHARED_STATUSES: readonly PropertyStatus[] = [
  AVAILABLE,
  RESERVED,
  UNDER_OFFER,
];

export function canTransition(
  from: PropertyStatus,
  to: PropertyStatus,
  listingType: ListingType,
): boolean {
  if (CLOSING_STATUSES.has(to) && CLOSING_STATUS[listingType] !== to) {
    return false;
  }
  return TRANSITIONS[from].includes(to);
}

/** The moves an agent may make by hand from `from`. */
export function agentTransitions(
  from: PropertyStatus,
  listingType: ListingType,
): PropertyStatus[] {
  return TRANSITIONS[from].filter(
    (to) => !CLOSING_STATUSES.has(to) && canTransition(from, to, listingType),
  );
}

/** SOLD and RENTED listings are read-only (decision 2026-11-26). */
export function isClosed(status: PropertyStatus): boolean {
  return CLOSING_STATUSES.has(status);
}
