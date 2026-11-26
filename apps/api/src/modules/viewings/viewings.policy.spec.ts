import { ForbiddenException } from '@nestjs/common';
import {
  PropertyStatus,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import { ViewingErrorCode } from './viewings.errors.js';
import { viewingsPolicy } from './viewings.policy.js';

const S = ViewingStatus;
const NOW = new Date('2026-12-01T10:00:00Z');
const LATER = new Date('2026-12-01T11:00:00Z');
const EARLIER = new Date('2026-12-01T09:00:00Z');

const codeOf = (run: () => void): string | undefined => {
  try {
    run();
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
};

describe('viewingsPolicy', () => {
  it('lets only agents write', () => {
    expect(() => viewingsPolicy.writerAgentId({ kind: 'agency' })).toThrow(
      ForbiddenException,
    );
  });

  it.each([
    PropertyStatus.AVAILABLE,
    PropertyStatus.RESERVED,
    PropertyStatus.UNDER_OFFER,
  ])('books on %s listings', (status) => {
    expect(codeOf(() => viewingsPolicy.assertBookable(status))).toBeUndefined();
  });

  it.each([
    PropertyStatus.DRAFT,
    PropertyStatus.WITHDRAWN,
    PropertyStatus.SOLD,
    PropertyStatus.RENTED,
  ])('refuses %s listings', (status) => {
    expect(codeOf(() => viewingsPolicy.assertBookable(status))).toBe(
      ViewingErrorCode.PROPERTY_UNAVAILABLE,
    );
  });

  it('books only in the future', () => {
    expect(
      codeOf(() => viewingsPolicy.assertFuture(LATER, NOW)),
    ).toBeUndefined();
    expect(codeOf(() => viewingsPolicy.assertFuture(NOW, NOW))).toBe(
      ViewingErrorCode.IN_PAST,
    );
  });

  describe('status', () => {
    const confirmed = (scheduledAt: Date) => ({
      status: S.CONFIRMED,
      scheduledAt,
    });

    it('completes or marks a no-show only after the start', () => {
      for (const to of [S.COMPLETED, S.NO_SHOW]) {
        expect(
          codeOf(() =>
            viewingsPolicy.assertTransition(confirmed(LATER), to, null, NOW),
          ),
        ).toBe(ViewingErrorCode.NOT_STARTED);
        expect(
          codeOf(() =>
            viewingsPolicy.assertTransition(confirmed(EARLIER), to, null, NOW),
          ),
        ).toBeUndefined();
      }
    });

    it('needs a reason to cancel', () => {
      expect(
        codeOf(() =>
          viewingsPolicy.assertTransition(
            confirmed(LATER),
            S.CANCELLED,
            ' ',
            NOW,
          ),
        ),
      ).toBe(ViewingErrorCode.CANCEL_REASON_REQUIRED);
    });

    it('refuses moves outside the state machine', () => {
      expect(
        codeOf(() =>
          viewingsPolicy.assertTransition(
            { status: S.REQUESTED, scheduledAt: EARLIER },
            S.COMPLETED,
            null,
            NOW,
          ),
        ),
      ).toBe(ViewingErrorCode.INVALID_STATUS_TRANSITION);
    });
  });

  it('reschedules requested and confirmed viewings only', () => {
    expect(
      codeOf(() => viewingsPolicy.assertReschedulable(S.CONFIRMED)),
    ).toBeUndefined();
    expect(codeOf(() => viewingsPolicy.assertReschedulable(S.CANCELLED))).toBe(
      ViewingErrorCode.NOT_RESCHEDULABLE,
    );
  });

  it('takes feedback once completed', () => {
    expect(
      codeOf(() => viewingsPolicy.assertFeedbackAllowed(S.COMPLETED)),
    ).toBeUndefined();
    expect(
      codeOf(() => viewingsPolicy.assertFeedbackAllowed(S.CONFIRMED)),
    ).toBe(ViewingErrorCode.FEEDBACK_NOT_ALLOWED);
  });
});
