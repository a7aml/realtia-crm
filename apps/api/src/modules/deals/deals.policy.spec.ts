import { ForbiddenException } from '@nestjs/common';
import {
  ClientStatus,
  ContractStatus,
  DealLostReason,
  DealStage,
  ListingType,
  PropertyStatus,
} from '../../generated/prisma/client.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { dealsPolicy } from './deals.policy.js';

const { NEW, VIEWING, OFFER, NEGOTIATION, CONTRACT, WON, LOST } = DealStage;
const AGENT = { kind: 'agent', agentProfileId: 'me' } as const;
const NO_OFFERS = {
  offerCount: 0,
  hasCounterOrPending: false,
  hasAcceptedOffer: false,
};
const ACCEPTED = {
  offerCount: 1,
  hasCounterOrPending: false,
  hasAcceptedOffer: true,
};

function codeOf(work: () => unknown): string | undefined {
  try {
    work();
  } catch (error) {
    if (error instanceof AppException) return error.code;
    if (error instanceof ForbiddenException) return 'FORBIDDEN';
    throw error;
  }
  return undefined;
}

describe('dealsPolicy', () => {
  describe('access', () => {
    it('tells the deal agent, the listing agent and the admin apart', () => {
      expect(dealsPolicy.accessOf(AGENT, 'me')).toBe('deal-agent');
      expect(dealsPolicy.accessOf(AGENT, 'other')).toBe('listing-agent');
      expect(dealsPolicy.accessOf({ kind: 'agency' }, 'me')).toBe('admin');
    });

    it('lets only the deal agent write', () => {
      expect(
        codeOf(() => dealsPolicy.assertDealAgent('deal-agent')),
      ).toBeUndefined();
      expect(codeOf(() => dealsPolicy.assertDealAgent('listing-agent'))).toBe(
        'FORBIDDEN',
      );
      expect(codeOf(() => dealsPolicy.assertDealAgent('admin'))).toBe(
        'FORBIDDEN',
      );
      expect(codeOf(() => dealsPolicy.writerAgentId({ kind: 'agency' }))).toBe(
        'FORBIDDEN',
      );
    });

    it("hides the client's contact from the listing agent only", () => {
      expect(dealsPolicy.canSeeClientContact('listing-agent')).toBe(false);
      expect(dealsPolicy.canSeeClientContact('deal-agent')).toBe(true);
      expect(dealsPolicy.canSeeClientContact('admin')).toBe(true);
    });
  });

  describe('create', () => {
    it('takes lead or active clients only', () => {
      expect(
        codeOf(() => dealsPolicy.assertClientEligible(ClientStatus.LEAD)),
      ).toBeUndefined();
      expect(
        codeOf(() => dealsPolicy.assertClientEligible(ClientStatus.ACTIVE)),
      ).toBeUndefined();
      expect(
        codeOf(() => dealsPolicy.assertClientEligible(ClientStatus.LOST)),
      ).toBe('DEAL_CLIENT_INVALID');
      expect(
        codeOf(() => dealsPolicy.assertClientEligible(ClientStatus.CLOSED)),
      ).toBe('DEAL_CLIENT_INVALID');
    });

    it.each([
      PropertyStatus.DRAFT,
      PropertyStatus.SOLD,
      PropertyStatus.WITHDRAWN,
    ])('refuses a %s listing', (status) => {
      expect(codeOf(() => dealsPolicy.assertListingOpen(status))).toBe(
        'DEAL_PROPERTY_UNAVAILABLE',
      );
    });

    it('needs the deal type to match the listing', () => {
      expect(
        codeOf(() =>
          dealsPolicy.assertTypeMatches(ListingType.RENT, ListingType.SALE),
        ),
      ).toBe('DEAL_TYPE_MISMATCH');
    });

    it('refuses a stale version', () => {
      expect(codeOf(() => dealsPolicy.assertVersion(3, 2))).toBe(
        'DEAL_CONFLICT',
      );
      expect(codeOf(() => dealsPolicy.assertVersion(3, 3))).toBeUndefined();
    });
  });

  describe('manual moves', () => {
    const move = (
      from: DealStage,
      to: DealStage,
      facts = NO_OFFERS,
      note: string | null = null,
      contract: ContractStatus | null = null,
    ) =>
      codeOf(() =>
        dealsPolicy.assertManualMove(from, to, facts, note, contract),
      );

    it('moves forward only when the requirement is met', () => {
      expect(move(NEW, VIEWING)).toBeUndefined();
      expect(move(VIEWING, OFFER)).toBe('DEAL_REQUIREMENT_NOT_MET');
      expect(move(NEGOTIATION, CONTRACT, ACCEPTED)).toBeUndefined();
    });

    it('never wins by hand', () => {
      expect(move(CONTRACT, WON, ACCEPTED)).toBe('DEAL_REQUIREMENT_NOT_MET');
    });

    it('refuses skipping stages and moves out of closed deals', () => {
      expect(move(NEW, OFFER)).toBe('DEAL_INVALID_STAGE_TRANSITION');
      expect(move(OFFER, NEW, NO_OFFERS, 'x')).toBe(
        'DEAL_INVALID_STAGE_TRANSITION',
      );
      expect(move(WON, CONTRACT, NO_OFFERS, 'x')).toBe(
        'DEAL_INVALID_STAGE_TRANSITION',
      );
      expect(move(LOST, NEW, NO_OFFERS, 'x')).toBe(
        'DEAL_INVALID_STAGE_TRANSITION',
      );
    });

    it('needs a note to go back one step', () => {
      expect(move(OFFER, VIEWING)).toBe('DEAL_NOTE_REQUIRED');
      expect(move(OFFER, VIEWING, NO_OFFERS, '  ')).toBe('DEAL_NOTE_REQUIRED');
      expect(move(OFFER, VIEWING, NO_OFFERS, 'Client paused')).toBeUndefined();
    });

    it('goes back from CONTRACT only while the contract is a draft', () => {
      expect(
        move(CONTRACT, NEGOTIATION, ACCEPTED, 'x', ContractStatus.DRAFT),
      ).toBeUndefined();
      expect(move(CONTRACT, NEGOTIATION, ACCEPTED, 'x', null)).toBeUndefined();
      expect(
        move(CONTRACT, NEGOTIATION, ACCEPTED, 'x', ContractStatus.SENT),
      ).toBe('DEAL_CONTRACT_NOT_DRAFT');
    });
  });

  describe('lose and reopen', () => {
    it('loses an open deal with a reason; OTHER needs a note', () => {
      expect(
        codeOf(() => dealsPolicy.assertLose(OFFER, DealLostReason.PRICE, null)),
      ).toBeUndefined();
      expect(
        codeOf(() => dealsPolicy.assertLose(OFFER, DealLostReason.OTHER, null)),
      ).toBe('DEAL_NOTE_REQUIRED');
      expect(
        codeOf(() => dealsPolicy.assertLose(WON, DealLostReason.PRICE, null)),
      ).toBe('DEAL_INVALID_STAGE_TRANSITION');
      expect(
        codeOf(() => dealsPolicy.assertLose(LOST, DealLostReason.PRICE, null)),
      ).toBe('DEAL_INVALID_STAGE_TRANSITION');
    });

    it('reopens to the stage it was lost at while the listing is open', () => {
      expect(
        dealsPolicy.assertReopen(LOST, OFFER, PropertyStatus.AVAILABLE),
      ).toBe(OFFER);
      expect(
        codeOf(() =>
          dealsPolicy.assertReopen(LOST, OFFER, PropertyStatus.SOLD),
        ),
      ).toBe('DEAL_NOT_REOPENABLE');
      expect(
        codeOf(() =>
          dealsPolicy.assertReopen(OFFER, null, PropertyStatus.AVAILABLE),
        ),
      ).toBe('DEAL_INVALID_STAGE_TRANSITION');
    });
  });

  describe('moves shown to the viewer', () => {
    const deal = {
      stage: CONTRACT,
      lostAtStage: null,
      propertyStatus: PropertyStatus.UNDER_OFFER,
      contractStatus: ContractStatus.SENT,
    };

    it('offers nothing to the listing agent or the admin', () => {
      for (const access of ['listing-agent', 'admin'] as const) {
        expect(dealsPolicy.moves(access, deal, ACCEPTED)).toMatchObject({
          forward: null,
          back: null,
          canLose: false,
          canEdit: false,
        });
      }
    });

    it('never offers WON, nor a back-step past a sent contract', () => {
      expect(dealsPolicy.moves('deal-agent', deal, ACCEPTED)).toMatchObject({
        forward: null,
        back: null,
        canLose: true,
      });
    });

    it('says which requirement blocks the next stage', () => {
      expect(
        dealsPolicy.moves('deal-agent', { ...deal, stage: VIEWING }, NO_OFFERS),
      ).toMatchObject({
        forward: OFFER,
        forwardBlockedBy: 'OFFER_NEEDED',
        back: NEW,
      });
    });

    it('offers reopen on a lost deal while the listing is open', () => {
      const lost = {
        ...deal,
        stage: LOST,
        lostAtStage: OFFER,
        contractStatus: null,
      };
      expect(dealsPolicy.moves('deal-agent', lost, NO_OFFERS).canReopen).toBe(
        true,
      );
      expect(
        dealsPolicy.moves(
          'deal-agent',
          { ...lost, propertyStatus: PropertyStatus.SOLD },
          NO_OFFERS,
        ).canReopen,
      ).toBe(false);
    });
  });
});
