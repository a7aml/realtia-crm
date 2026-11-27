import {
  DealStage,
  OfferParty,
  OfferStatus,
} from '../../generated/prisma/client.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { canTransition, takesOffers } from './offer-status.machine.js';
import { offersPolicy } from './offers.policy.js';
import type { OfferRow } from './offers.types.js';

const NOW = new Date('2026-11-27T10:00:00Z');
const STATUSES = Object.values(OfferStatus);

function codeOf(work: () => unknown): string | undefined {
  try {
    work();
  } catch (error) {
    if (error instanceof AppException) return error.code;
    throw error;
  }
  return undefined;
}

const offer = (over: Partial<OfferRow> = {}): OfferRow => ({
  id: 'o1',
  dealId: 'd1',
  parentOfferId: null,
  madeBy: OfferParty.CLIENT,
  amount: '950000.00',
  currency: 'SGD',
  status: OfferStatus.PENDING,
  conditions: null,
  expiresAt: null,
  respondedAt: null,
  ...over,
});

describe('offer status machine', () => {
  it.each(
    STATUSES.flatMap((from) => STATUSES.map((to) => [from, to] as const)),
  )('%s → %s', (from, to) => {
    const allowed = from === OfferStatus.PENDING && to !== OfferStatus.PENDING;
    expect(canTransition(from, to)).toBe(allowed);
  });

  it('takes offers from NEW to NEGOTIATION only', () => {
    expect(Object.values(DealStage).filter(takesOffers)).toEqual([
      DealStage.NEW,
      DealStage.VIEWING,
      DealStage.OFFER,
      DealStage.NEGOTIATION,
    ]);
  });
});

describe('offersPolicy', () => {
  it('refuses offers on closed deals and from CONTRACT on', () => {
    expect(
      codeOf(() => offersPolicy.assertDealTakesOffers(DealStage.WON)),
    ).toBe('OFFER_DEAL_CLOSED');
    expect(
      codeOf(() => offersPolicy.assertDealTakesOffers(DealStage.LOST)),
    ).toBe('OFFER_DEAL_CLOSED');
    expect(
      codeOf(() => offersPolicy.assertDealTakesOffers(DealStage.CONTRACT)),
    ).toBe('OFFER_STAGE_NOT_ALLOWED');
    expect(
      codeOf(() => offersPolicy.assertDealTakesOffers(DealStage.NEW)),
    ).toBeUndefined();
  });

  it("needs the deal's currency", () => {
    expect(codeOf(() => offersPolicy.assertCurrency('USD', 'SGD'))).toBe(
      'OFFER_CURRENCY_MISMATCH',
    );
    expect(
      codeOf(() => offersPolicy.assertCurrency('SGD', 'SGD')),
    ).toBeUndefined();
  });

  it('needs an expiry in the future', () => {
    expect(codeOf(() => offersPolicy.assertFutureExpiry(NOW, NOW))).toBe(
      'OFFER_EXPIRY_IN_PAST',
    );
    expect(
      codeOf(() => offersPolicy.assertFutureExpiry(null, NOW)),
    ).toBeUndefined();
  });

  it('allows one pending offer, and none after an accepted one', () => {
    expect(
      codeOf(() =>
        offersPolicy.assertCanAdd({ hasPending: true, hasAccepted: false }),
      ),
    ).toBe('OFFER_PENDING_EXISTS');
    expect(
      codeOf(() =>
        offersPolicy.assertCanAdd({ hasPending: false, hasAccepted: true }),
      ),
    ).toBe('OFFER_ALREADY_ACCEPTED');
    expect(
      codeOf(() =>
        offersPolicy.assertCanAdd({ hasPending: false, hasAccepted: false }),
      ),
    ).toBeUndefined();
  });

  it('answers only a pending offer that has not expired', () => {
    expect(
      codeOf(() =>
        offersPolicy.assertAnswerable(
          offer({ status: OfferStatus.REJECTED }),
          OfferStatus.ACCEPTED,
          NOW,
        ),
      ),
    ).toBe('OFFER_NOT_PENDING');
    expect(
      codeOf(() =>
        offersPolicy.assertAnswerable(
          offer({ expiresAt: new Date('2026-11-27T09:00:00Z') }),
          OfferStatus.ACCEPTED,
          NOW,
        ),
      ),
    ).toBe('OFFER_EXPIRED');
    expect(
      codeOf(() =>
        offersPolicy.assertAnswerable(offer(), OfferStatus.ACCEPTED, NOW),
      ),
    ).toBeUndefined();
  });
});
