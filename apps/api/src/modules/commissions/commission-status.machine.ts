import { CommissionStatus } from '../../generated/prisma/client.js';

const { PENDING, APPROVED, PAID, CANCELLED } = CommissionStatus;

/**
 * Every allowed commission status change (commissions.md §3), in one place:
 *   PENDING → APPROVED → PAID; PENDING / APPROVED → CANCELLED.
 * PAID and CANCELLED are final.
 */
const TRANSITIONS: Readonly<
  Record<CommissionStatus, readonly CommissionStatus[]>
> = {
  [PENDING]: [APPROVED, CANCELLED],
  [APPROVED]: [PAID, CANCELLED],
  [PAID]: [],
  [CANCELLED]: [],
};

/** Statuses whose amount can still be adjusted (§4). */
const ADJUSTABLE = new Set<CommissionStatus>([PENDING, APPROVED]);

export function canTransition(
  from: CommissionStatus,
  to: CommissionStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function nextStatuses(from: CommissionStatus): CommissionStatus[] {
  return [...TRANSITIONS[from]];
}

export function isAdjustable(status: CommissionStatus): boolean {
  return ADJUSTABLE.has(status);
}
