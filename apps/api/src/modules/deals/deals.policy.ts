import { ForbiddenException } from '@nestjs/common';
import {
  ClientStatus,
  ContractStatus,
  DealLostReason,
  DealStage,
  type ListingType,
  PropertyStatus,
} from '../../generated/prisma/client.js';
import type { RecordScope } from '../access/record-scope.js';
import {
  classifyMove,
  type DealFacts,
  isOpen,
  type ManualMove,
  missingRequirement,
  nextStage,
  previousStage,
  reopenTarget,
} from './deal-stage.machine.js';
import { dealErrors } from './deals.errors.js';
import type { DealAccess } from './deals.types.js';

/** Listings a deal can be made on, or reopened on (deals.md §2, §3). */
const OPEN_LISTING = new Set<PropertyStatus>([
  PropertyStatus.AVAILABLE,
  PropertyStatus.RESERVED,
  PropertyStatus.UNDER_OFFER,
]);

/** Clients who can get a deal (decision 2026-11-27). */
const ELIGIBLE_CLIENT = new Set<ClientStatus>([
  ClientStatus.LEAD,
  ClientStatus.ACTIVE,
]);

/** The moves a deal agent may offer on a deal now (for the board and detail). */
export interface DealMoves {
  forward: DealStage | null;
  /** Why `forward` is refused right now, when it is. */
  forwardBlockedBy: string | null;
  back: DealStage | null;
  canLose: boolean;
  canReopen: boolean;
  canEdit: boolean;
}

/**
 * Access and stage rules for deals (docs/business/deals.md). Reading is
 * scoped in the repository; this file holds who may write and what moves.
 */
export const dealsPolicy = {
  /** Only agents write, as themselves (admins get 403 from @Roles first). */
  writerAgentId(scope: RecordScope): string {
    if (scope.kind !== 'agent') throw new ForbiddenException();
    return scope.agentProfileId;
  },

  /** §1: how this viewer relates to a deal they may read. */
  accessOf(scope: RecordScope, agentProfileId: string): DealAccess {
    if (scope.kind === 'agency') return 'admin';
    return scope.agentProfileId === agentProfileId
      ? 'deal-agent'
      : 'listing-agent';
  },

  /** §1: the listing agent reads; only the deal agent writes (else 403). */
  assertDealAgent(access: DealAccess): void {
    if (access !== 'deal-agent') throw new ForbiddenException();
  },

  /** §1: the client's email and phone stay hidden from the listing agent. */
  canSeeClientContact(access: DealAccess): boolean {
    return access !== 'listing-agent';
  },

  assertClientEligible(status: ClientStatus): void {
    if (!ELIGIBLE_CLIENT.has(status)) throw dealErrors.clientInvalid();
  },

  assertListingOpen(status: PropertyStatus): void {
    if (!OPEN_LISTING.has(status)) throw dealErrors.propertyUnavailable();
  },

  assertTypeMatches(dealType: ListingType, listingType: ListingType): void {
    if (dealType !== listingType) throw dealErrors.typeMismatch();
  },

  /** §3: optimistic concurrency on Deal.version. */
  assertVersion(current: number, given: number): void {
    if (current !== given) throw dealErrors.conflict();
  },

  assertEditable(stage: DealStage): void {
    if (!isOpen(stage)) throw dealErrors.closed();
  },

  /**
   * §3: one step forward when the requirement is met, or one step back with
   * a note. Going back from CONTRACT needs the contract still in DRAFT.
   */
  assertManualMove(
    from: DealStage,
    to: DealStage,
    facts: DealFacts,
    note: string | null,
    contractStatus: ContractStatus | null,
  ): ManualMove {
    const move = classifyMove(from, to);
    if (!move) {
      if (to === DealStage.WON && isOpen(from)) {
        throw dealErrors.requirementNotMet('CONTRACT_SIGNATURE_NEEDED');
      }
      throw dealErrors.invalidTransition(from, to);
    }
    if (move.kind === 'forward') {
      const missing = missingRequirement(to, facts);
      if (missing) throw dealErrors.requirementNotMet(missing);
      return move;
    }
    if (!note?.trim()) {
      throw dealErrors.noteRequired('Say why the deal goes back a stage.');
    }
    if (
      from === DealStage.CONTRACT &&
      contractStatus !== null &&
      contractStatus !== ContractStatus.DRAFT
    ) {
      throw dealErrors.contractNotDraft();
    }
    return move;
  },

  /** §3: from any open stage, with a reason; OTHER needs a note. */
  assertLose(stage: DealStage, reason: DealLostReason, note: string | null) {
    if (!isOpen(stage)) {
      throw dealErrors.invalidTransition(stage, DealStage.LOST);
    }
    if (reason === DealLostReason.OTHER && !note?.trim()) {
      throw dealErrors.noteRequired('Say why the deal was lost.');
    }
  },

  /** §3: back to the stage it was lost at, while the listing is open. */
  assertReopen(
    stage: DealStage,
    lostAtStage: DealStage | null,
    listingStatus: PropertyStatus,
  ): DealStage {
    const target = reopenTarget(stage, lostAtStage);
    if (!target) throw dealErrors.invalidTransition(stage, 'a reopened stage');
    if (!OPEN_LISTING.has(listingStatus)) throw dealErrors.notReopenable();
    return target;
  },

  /** What the deal agent may do now; nothing for anyone else. */
  moves(
    access: DealAccess,
    deal: {
      stage: DealStage;
      lostAtStage: DealStage | null;
      propertyStatus: PropertyStatus;
      contractStatus: ContractStatus | null;
    },
    facts: DealFacts,
  ): DealMoves {
    const none: DealMoves = {
      forward: null,
      forwardBlockedBy: null,
      back: null,
      canLose: false,
      canReopen: false,
      canEdit: false,
    };
    if (access !== 'deal-agent') return none;
    const forward = nextStage(deal.stage);
    const missing = forward ? missingRequirement(forward, facts) : null;
    const back = previousStage(deal.stage);
    const backBlocked =
      deal.stage === DealStage.CONTRACT &&
      deal.contractStatus !== null &&
      deal.contractStatus !== ContractStatus.DRAFT;
    return {
      // WON is never a manual move: only a signed contract wins.
      forward: forward === DealStage.WON ? null : forward,
      forwardBlockedBy:
        forward && forward !== DealStage.WON && missing ? missing : null,
      back: backBlocked ? null : back,
      canLose: isOpen(deal.stage),
      canReopen:
        reopenTarget(deal.stage, deal.lostAtStage) !== null &&
        OPEN_LISTING.has(deal.propertyStatus),
      canEdit: isOpen(deal.stage),
    };
  },
};
