import { DealStage } from '../../generated/prisma/client.js';

const { NEW, VIEWING, OFFER, NEGOTIATION, CONTRACT, WON, LOST } = DealStage;

/**
 * Every allowed stage change (deals.md §3), in one place:
 *   NEW → VIEWING → OFFER → NEGOTIATION → CONTRACT → WON
 *   any open stage → LOST; LOST → the stage it was lost at (reopen)
 * Forward moves have requirements; back moves are one step with a note;
 * WON is never manual (only a signed contract wins a deal).
 */
export const PIPELINE: readonly DealStage[] = [
  NEW,
  VIEWING,
  OFFER,
  NEGOTIATION,
  CONTRACT,
  WON,
];

/** Stages of a deal still in play (not WON or LOST). */
export const OPEN_STAGES: readonly DealStage[] = [
  NEW,
  VIEWING,
  OFFER,
  NEGOTIATION,
  CONTRACT,
];

/** What the forward requirements look at (deals.md §3). */
export interface DealFacts {
  offerCount: number;
  /** A COUNTERED or PENDING offer exists. */
  hasCounterOrPending: boolean;
  hasAcceptedOffer: boolean;
}

export type ManualMove =
  { kind: 'forward'; to: DealStage } | { kind: 'back'; to: DealStage };

/** Why a forward move is refused: the requirement that is not met. */
export type Requirement =
  | 'OFFER_NEEDED'
  | 'COUNTER_OR_PENDING_NEEDED'
  | 'ACCEPTED_OFFER_NEEDED'
  | 'CONTRACT_SIGNATURE_NEEDED';

const REQUIREMENTS: Partial<
  Record<
    DealStage,
    { requirement: Requirement; met: (f: DealFacts) => boolean }
  >
> = {
  [OFFER]: { requirement: 'OFFER_NEEDED', met: (f) => f.offerCount > 0 },
  [NEGOTIATION]: {
    requirement: 'COUNTER_OR_PENDING_NEEDED',
    met: (f) => f.hasCounterOrPending,
  },
  [CONTRACT]: {
    requirement: 'ACCEPTED_OFFER_NEEDED',
    met: (f) => f.hasAcceptedOffer,
  },
  [WON]: { requirement: 'CONTRACT_SIGNATURE_NEEDED', met: () => false },
};

export function isOpen(stage: DealStage): boolean {
  return OPEN_STAGES.includes(stage);
}

function indexOf(stage: DealStage): number {
  return PIPELINE.indexOf(stage);
}

/** The next stage on the pipeline, or null at the end (or when closed). */
export function nextStage(stage: DealStage): DealStage | null {
  if (!isOpen(stage)) return null;
  return PIPELINE[indexOf(stage) + 1] ?? null;
}

/** One step back, or null at NEW (or when closed). */
export function previousStage(stage: DealStage): DealStage | null {
  if (!isOpen(stage) || stage === NEW) return null;
  return PIPELINE[indexOf(stage) - 1] ?? null;
}

/**
 * Classifies a manual move from `from` to `to`: one step forward or one step
 * back. Anything else (skipping stages, WON/LOST, from a closed deal) is null.
 */
export function classifyMove(
  from: DealStage,
  to: DealStage,
): ManualMove | null {
  if (to === nextStage(from)) return { kind: 'forward', to };
  if (to === previousStage(from)) return { kind: 'back', to };
  return null;
}

/** The requirement a forward move into `to` misses, or null when met. */
export function missingRequirement(
  to: DealStage,
  facts: DealFacts,
): Requirement | null {
  const rule = REQUIREMENTS[to];
  return rule && !rule.met(facts) ? rule.requirement : null;
}

/**
 * Automatic moves (deals.md §3): the stage an event moves a deal to, or null
 * when the deal stays where it is. Events never move a deal backwards.
 */
export type DealEvent =
  | 'VIEWING_CREATED'
  | 'OFFER_MADE'
  | 'COUNTER_OFFER_MADE'
  | 'CONTRACT_CREATED'
  | 'CONTRACT_SIGNED';

const EVENT_TARGET: Record<DealEvent, DealStage> = {
  VIEWING_CREATED: VIEWING,
  OFFER_MADE: OFFER,
  COUNTER_OFFER_MADE: NEGOTIATION,
  CONTRACT_CREATED: CONTRACT,
  CONTRACT_SIGNED: WON,
};

export function automaticTarget(
  from: DealStage,
  event: DealEvent,
): DealStage | null {
  if (!isOpen(from)) return null;
  // A viewing only moves a NEW deal (deals.md §3).
  if (event === 'VIEWING_CREATED') return from === NEW ? VIEWING : null;
  const to = EVENT_TARGET[event];
  return indexOf(to) > indexOf(from) ? to : null;
}

/** Reopening goes back to the stage the deal was lost at. */
export function reopenTarget(
  stage: DealStage,
  lostAtStage: DealStage | null,
): DealStage | null {
  return stage === LOST && lostAtStage && isOpen(lostAtStage)
    ? lostAtStage
    : null;
}
