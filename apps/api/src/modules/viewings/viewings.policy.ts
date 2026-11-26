import { ForbiddenException } from '@nestjs/common';
import {
  PropertyStatus,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import type { RecordScope } from '../access/record-scope.js';
import {
  canTransition,
  isActive,
  needsStart,
} from './viewing-status.machine.js';
import { viewingErrors } from './viewings.errors.js';

/** Listings open for viewings (viewings.md §3). */
const BOOKABLE = new Set<PropertyStatus>([
  PropertyStatus.AVAILABLE,
  PropertyStatus.RESERVED,
  PropertyStatus.UNDER_OFFER,
]);

/**
 * Access and data rules for viewings (docs/business/viewings.md). Reading is
 * scoped in the repositories; this file holds the write rules.
 */
export const viewingsPolicy = {
  /** Only agents write, as themselves (admins get 403 from @Roles first). */
  writerAgentId(scope: RecordScope): string {
    if (scope.kind !== 'agent') throw new ForbiddenException();
    return scope.agentProfileId;
  },

  assertBookable(status: PropertyStatus): void {
    if (!BOOKABLE.has(status)) throw viewingErrors.propertyUnavailable();
  },

  /** §3: viewings are booked (and moved) into the future. */
  assertFuture(start: Date, now: Date): void {
    if (start.getTime() <= now.getTime()) throw viewingErrors.inPast();
  },

  /** §4 and the decisions: time-bound moves only once it has started. */
  assertTransition(
    viewing: { status: ViewingStatus; scheduledAt: Date },
    to: ViewingStatus,
    cancelReason: string | null,
    now: Date,
  ): void {
    if (!canTransition(viewing.status, to)) {
      throw viewingErrors.invalidTransition(viewing.status, to);
    }
    if (needsStart(to) && now.getTime() < viewing.scheduledAt.getTime()) {
      throw viewingErrors.notStarted();
    }
    if (to === ViewingStatus.CANCELLED && !cancelReason?.trim()) {
      throw viewingErrors.cancelReasonRequired();
    }
  },

  /** §4: only REQUESTED or CONFIRMED viewings move. */
  assertReschedulable(status: ViewingStatus): void {
    if (!isActive(status)) throw viewingErrors.notReschedulable();
  },

  /** §4: feedback and rating once COMPLETED. */
  assertFeedbackAllowed(status: ViewingStatus): void {
    if (status !== ViewingStatus.COMPLETED) {
      throw viewingErrors.feedbackNotAllowed();
    }
  },
};
