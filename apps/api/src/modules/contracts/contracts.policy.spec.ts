import {
  ContractStatus,
  ContractType,
  DealStage,
  ListingType,
} from '../../generated/prisma/client.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { agentMoves, canMove } from './contract-status.machine.js';
import { contractsPolicy } from './contracts.policy.js';

const { DRAFT, SENT, SIGNED, ACTIVE, COMPLETED, TERMINATED, EXPIRED } =
  ContractStatus;
const NOW = new Date('2026-11-27T10:00:00Z');
const START = new Date('2026-12-01T00:00:00Z');

function codeOf(work: () => unknown): string | undefined {
  try {
    work();
  } catch (error) {
    if (error instanceof AppException) return error.code;
    throw error;
  }
  return undefined;
}

describe('contract status machine', () => {
  it('runs a sale DRAFT → SENT → SIGNED → COMPLETED, all by the agent', () => {
    expect(agentMoves(ContractType.SALE, DRAFT)).toEqual([SENT]);
    expect(agentMoves(ContractType.SALE, SENT)).toEqual([SIGNED]);
    expect(agentMoves(ContractType.SALE, SIGNED)).toEqual([COMPLETED]);
    for (const end of [COMPLETED, TERMINATED, EXPIRED, ACTIVE]) {
      expect(agentMoves(ContractType.SALE, end)).toEqual([]);
    }
    expect(canMove(ContractType.SALE, SIGNED, ACTIVE, 'system')).toBe(false);
    expect(canMove(ContractType.SALE, SIGNED, TERMINATED, 'agent')).toBe(false);
  });

  it('runs a rental with date moves left to the system', () => {
    expect(agentMoves(ContractType.RENTAL, SIGNED)).toEqual([TERMINATED]);
    expect(agentMoves(ContractType.RENTAL, ACTIVE)).toEqual([
      COMPLETED,
      TERMINATED,
    ]);
    expect(canMove(ContractType.RENTAL, SIGNED, ACTIVE, 'system')).toBe(true);
    expect(canMove(ContractType.RENTAL, SIGNED, ACTIVE, 'agent')).toBe(false);
    expect(canMove(ContractType.RENTAL, ACTIVE, EXPIRED, 'system')).toBe(true);
    expect(canMove(ContractType.RENTAL, ACTIVE, EXPIRED, 'agent')).toBe(false);
    expect(canMove(ContractType.RENTAL, DRAFT, SIGNED, 'agent')).toBe(false);
  });
});

describe('contractsPolicy', () => {
  it('creates only on an open deal with an accepted offer and no contract', () => {
    const ok = {
      stage: DealStage.NEGOTIATION,
      hasAcceptedOffer: true,
      hasContract: false,
    };
    expect(codeOf(() => contractsPolicy.assertCanCreate(ok))).toBeUndefined();
    expect(
      codeOf(() =>
        contractsPolicy.assertCanCreate({ ...ok, hasAcceptedOffer: false }),
      ),
    ).toBe('CONTRACT_NO_ACCEPTED_OFFER');
    expect(
      codeOf(() =>
        contractsPolicy.assertCanCreate({ ...ok, hasContract: true }),
      ),
    ).toBe('CONTRACT_EXISTS');
    expect(
      codeOf(() =>
        contractsPolicy.assertCanCreate({ ...ok, stage: DealStage.LOST }),
      ),
    ).toBe('CONTRACT_DEAL_CLOSED');
  });

  it('matches the deal type and checks the dates', () => {
    expect(
      codeOf(() =>
        contractsPolicy.assertTypeMatches(
          ContractType.RENTAL,
          ListingType.SALE,
        ),
      ),
    ).toBe('CONTRACT_TYPE_MISMATCH');
    expect(
      codeOf(() =>
        contractsPolicy.assertDates(ContractType.RENTAL, START, null),
      ),
    ).toBe('CONTRACT_END_DATE_REQUIRED');
    expect(
      codeOf(() =>
        contractsPolicy.assertDates(ContractType.SALE, START, START),
      ),
    ).toBe('CONTRACT_DATES_INVALID');
    expect(
      codeOf(() => contractsPolicy.assertDates(ContractType.SALE, START, null)),
    ).toBeUndefined();
  });

  describe('agent moves', () => {
    const sent: {
      type: ContractType;
      status: ContractStatus;
      documentId: string;
    } = {
      type: ContractType.SALE,
      status: SENT,
      documentId: 'doc',
    };
    const move = (
      contract: typeof sent,
      to: ContractStatus,
      input: { signedAt: Date | null; terminationReason: string | null },
      stage: DealStage = DealStage.CONTRACT,
    ) =>
      codeOf(() =>
        contractsPolicy.assertAgentMove(contract, to, input, stage, NOW),
      );

    it('signs only with the PDF, a past signing date and the deal at CONTRACT', () => {
      const signed = { signedAt: NOW, terminationReason: null };
      expect(move(sent, SIGNED, signed)).toBeUndefined();
      expect(move({ ...sent, documentId: '' }, SIGNED, signed)).toBe(
        'CONTRACT_DOCUMENT_REQUIRED',
      );
      expect(
        move(sent, SIGNED, { signedAt: null, terminationReason: null }),
      ).toBe('CONTRACT_SIGNED_AT_INVALID');
      expect(
        move(sent, SIGNED, {
          signedAt: new Date(NOW.getTime() + 60_000),
          terminationReason: null,
        }),
      ).toBe('CONTRACT_SIGNED_AT_INVALID');
      expect(move(sent, SIGNED, signed, DealStage.LOST)).toBe(
        'CONTRACT_DEAL_CLOSED',
      );
    });

    it('terminates a rental only with a reason', () => {
      const rental = {
        type: ContractType.RENTAL,
        status: ACTIVE,
        documentId: 'd',
      };
      expect(
        move(rental, TERMINATED, { signedAt: null, terminationReason: ' ' }),
      ).toBe('CONTRACT_TERMINATION_REASON_REQUIRED');
      expect(
        move(rental, TERMINATED, {
          signedAt: null,
          terminationReason: 'Tenant relocated',
        }),
      ).toBeUndefined();
    });

    it('refuses moves outside the flow', () => {
      expect(
        move(sent, COMPLETED, { signedAt: null, terminationReason: null }),
      ).toBe('CONTRACT_INVALID_STATUS_TRANSITION');
    });
  });

  it('edits drafts only and takes the PDF until signed', () => {
    expect(codeOf(() => contractsPolicy.assertDraft(SENT))).toBe(
      'CONTRACT_NOT_DRAFT',
    );
    expect(
      codeOf(() => contractsPolicy.assertTakesDocument(SENT)),
    ).toBeUndefined();
    expect(codeOf(() => contractsPolicy.assertTakesDocument(SIGNED))).toBe(
      'CONTRACT_DOCUMENT_LOCKED',
    );
    expect(contractsPolicy.canDownload('listing-agent')).toBe(false);
    expect(contractsPolicy.canDownload('admin')).toBe(true);
  });
});
