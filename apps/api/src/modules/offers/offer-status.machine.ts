import { DealStage, OfferStatus } from '../../generated/prisma/client.js';

const { PENDING, ACCEPTED, REJECTED, COUNTERED, WITHDRAWN, EXPIRED } =
  OfferStatus;

/**
 * Every allowed offer status change (offers.md §4), in one place: only a
 * PENDING offer moves, to ACCEPTED, REJECTED, COUNTERED (a new pending
 * offer answers it), WITHDRAWN or EXPIRED (the queue job).
 */
const TRANSITIONS: Readonly<Record<OfferStatus, readonly OfferStatus[]>> = {
  [PENDING]: [ACCEPTED, REJECTED, COUNTERED, WITHDRAWN, EXPIRED],
  [ACCEPTED]: [],
  [REJECTED]: [],
  [COUNTERED]: [],
  [WITHDRAWN]: [],
  [EXPIRED]: [],
};

/** Deal stages that take offers; NEW moves to OFFER on the first (§3). */
export const OFFER_STAGES: readonly DealStage[] = [
  DealStage.NEW,
  DealStage.VIEWING,
  DealStage.OFFER,
  DealStage.NEGOTIATION,
];

export function canTransition(from: OfferStatus, to: OfferStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function takesOffers(stage: DealStage): boolean {
  return OFFER_STAGES.includes(stage);
}
