import { ViewingStatus } from '../../generated/prisma/client.js';

const { REQUESTED, CONFIRMED, COMPLETED, CANCELLED, NO_SHOW } = ViewingStatus;

/**
 * Every allowed status change (viewings.md §4), in one place:
 *   REQUESTED → CONFIRMED → COMPLETED
 *   REQUESTED/CONFIRMED → CANCELLED (reason) or NO_SHOW (after the start)
 */
const TRANSITIONS: Readonly<Record<ViewingStatus, readonly ViewingStatus[]>> = {
  [REQUESTED]: [CONFIRMED, CANCELLED, NO_SHOW],
  [CONFIRMED]: [COMPLETED, CANCELLED, NO_SHOW],
  [COMPLETED]: [],
  [CANCELLED]: [],
  [NO_SHOW]: [],
};

/** Only after the scheduled start (§4 and decision 2026-11-26). */
const AFTER_START = new Set<ViewingStatus>([COMPLETED, NO_SHOW]);

/** Viewings in these statuses hold their time slot (decision). */
export const ACTIVE_STATUSES: readonly ViewingStatus[] = [REQUESTED, CONFIRMED];

export function canTransition(from: ViewingStatus, to: ViewingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function needsStart(to: ViewingStatus): boolean {
  return AFTER_START.has(to);
}

/** The moves available now: time-bound ones only once it has started. */
export function nextStatuses(
  from: ViewingStatus,
  hasStarted: boolean,
): ViewingStatus[] {
  return TRANSITIONS[from].filter((to) => hasStarted || !needsStart(to));
}

export function isActive(status: ViewingStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}
