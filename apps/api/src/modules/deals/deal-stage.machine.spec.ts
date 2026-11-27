import { DealStage } from '../../generated/prisma/client.js';
import {
  automaticTarget,
  classifyMove,
  type DealEvent,
  isOpen,
  missingRequirement,
  nextStage,
  previousStage,
  reopenTarget,
} from './deal-stage.machine.js';

const { NEW, VIEWING, OFFER, NEGOTIATION, CONTRACT, WON, LOST } = DealStage;
const ALL = Object.values(DealStage);
const OPEN = [NEW, VIEWING, OFFER, NEGOTIATION, CONTRACT];

const facts = (
  over: Partial<Parameters<typeof missingRequirement>[1]> = {},
) => ({
  offerCount: 0,
  hasCounterOrPending: false,
  hasAcceptedOffer: false,
  ...over,
});

describe('deal stage machine', () => {
  it('knows the open stages', () => {
    expect(ALL.filter(isOpen)).toEqual(OPEN);
  });

  describe('manual moves', () => {
    const allowed: Record<
      DealStage,
      { forward?: DealStage; back?: DealStage }
    > = {
      [NEW]: { forward: VIEWING },
      [VIEWING]: { forward: OFFER, back: NEW },
      [OFFER]: { forward: NEGOTIATION, back: VIEWING },
      [NEGOTIATION]: { forward: CONTRACT, back: OFFER },
      [CONTRACT]: { forward: WON, back: NEGOTIATION },
      [WON]: {},
      [LOST]: {},
    };

    it.each(ALL.flatMap((from) => ALL.map((to) => [from, to] as const)))(
      '%s → %s',
      (from, to) => {
        const rule = allowed[from];
        const move = classifyMove(from, to);
        if (to === rule.forward) expect(move).toEqual({ kind: 'forward', to });
        else if (to === rule.back) expect(move).toEqual({ kind: 'back', to });
        else expect(move).toBeNull();
      },
    );

    it('steps along the pipeline and stops at the ends', () => {
      expect(nextStage(CONTRACT)).toBe(WON);
      expect(nextStage(WON)).toBeNull();
      expect(nextStage(LOST)).toBeNull();
      expect(previousStage(NEW)).toBeNull();
      expect(previousStage(WON)).toBeNull();
    });
  });

  describe('forward requirements', () => {
    it('lets NEW → VIEWING through with no requirement', () => {
      expect(missingRequirement(VIEWING, facts())).toBeNull();
    });

    it('needs an offer for OFFER', () => {
      expect(missingRequirement(OFFER, facts())).toBe('OFFER_NEEDED');
      expect(missingRequirement(OFFER, facts({ offerCount: 1 }))).toBeNull();
    });

    it('needs a counter or pending offer for NEGOTIATION', () => {
      expect(missingRequirement(NEGOTIATION, facts({ offerCount: 2 }))).toBe(
        'COUNTER_OR_PENDING_NEEDED',
      );
      expect(
        missingRequirement(NEGOTIATION, facts({ hasCounterOrPending: true })),
      ).toBeNull();
    });

    it('needs an accepted offer for CONTRACT', () => {
      expect(
        missingRequirement(CONTRACT, facts({ hasCounterOrPending: true })),
      ).toBe('ACCEPTED_OFFER_NEEDED');
      expect(
        missingRequirement(CONTRACT, facts({ hasAcceptedOffer: true })),
      ).toBeNull();
    });

    it('never lets WON through by hand', () => {
      expect(
        missingRequirement(
          WON,
          facts({ offerCount: 3, hasAcceptedOffer: true }),
        ),
      ).toBe('CONTRACT_SIGNATURE_NEEDED');
    });
  });

  describe('automatic moves', () => {
    const cases: [DealStage, DealEvent, DealStage | null][] = [
      [NEW, 'VIEWING_CREATED', VIEWING],
      [VIEWING, 'VIEWING_CREATED', null],
      [OFFER, 'VIEWING_CREATED', null],
      [NEW, 'OFFER_MADE', OFFER],
      [VIEWING, 'OFFER_MADE', OFFER],
      [OFFER, 'OFFER_MADE', null],
      [NEGOTIATION, 'OFFER_MADE', null],
      [OFFER, 'COUNTER_OFFER_MADE', NEGOTIATION],
      [NEGOTIATION, 'COUNTER_OFFER_MADE', null],
      [NEGOTIATION, 'CONTRACT_CREATED', CONTRACT],
      [OFFER, 'CONTRACT_CREATED', CONTRACT],
      [CONTRACT, 'CONTRACT_SIGNED', WON],
      [WON, 'OFFER_MADE', null],
      [LOST, 'VIEWING_CREATED', null],
      [LOST, 'CONTRACT_SIGNED', null],
    ];

    it.each(cases)('%s on %s → %s', (from, event, to) => {
      expect(automaticTarget(from, event)).toBe(to);
    });
  });

  describe('reopen', () => {
    it('goes back to the stage it was lost at', () => {
      expect(reopenTarget(LOST, NEGOTIATION)).toBe(NEGOTIATION);
    });

    it('needs a lost deal with a recorded open stage', () => {
      expect(reopenTarget(LOST, null)).toBeNull();
      expect(reopenTarget(LOST, WON)).toBeNull();
      expect(reopenTarget(OFFER, VIEWING)).toBeNull();
    });
  });
});
