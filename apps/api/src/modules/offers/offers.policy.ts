import { DealStage, OfferStatus } from '../../generated/prisma/client.js';
import { isOpen } from '../deals/deal-stage.machine.js';
import { canTransition, takesOffers } from './offer-status.machine.js';
import { offerErrors } from './offers.errors.js';
import type { OfferRow } from './offers.types.js';

/**
 * Offer rules (docs/business/offers.md). Who may write is the deal's rule
 * (DealAccess); this file holds what an offer may do.
 */
export const offersPolicy = {
  /** §3: an open deal in a stage that takes offers. */
  assertDealTakesOffers(stage: DealStage): void {
    if (!isOpen(stage)) throw offerErrors.dealClosed();
    if (!takesOffers(stage)) throw offerErrors.stageNotAllowed();
  },

  assertDealOpen(stage: DealStage): void {
    if (!isOpen(stage)) throw offerErrors.dealClosed();
  },

  /** §2: the deal's currency. */
  assertCurrency(given: string, dealCurrency: string): void {
    if (given !== dealCurrency)
      throw offerErrors.currencyMismatch(dealCurrency);
  },

  assertFutureExpiry(expiresAt: Date | null, now: Date): void {
    if (expiresAt && expiresAt.getTime() <= now.getTime()) {
      throw offerErrors.expiryInPast();
    }
  },

  /** §3: one pending offer; none after an accepted one. */
  assertCanAdd(state: { hasPending: boolean; hasAccepted: boolean }): void {
    if (state.hasAccepted) throw offerErrors.alreadyAccepted();
    if (state.hasPending) throw offerErrors.pendingExists();
  },

  /** §4: only a pending offer that has not expired is answered. */
  assertAnswerable(offer: OfferRow, to: OfferStatus, now: Date): void {
    if (!canTransition(offer.status, to)) {
      throw offerErrors.notPending(offer.status);
    }
    if (offer.expiresAt && offer.expiresAt.getTime() <= now.getTime()) {
      throw offerErrors.expired();
    }
  },
};
