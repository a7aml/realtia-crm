import {
  ContractStatus,
  ContractType,
  DealStage,
  type ListingType,
} from '../../generated/prisma/client.js';
import type { DealAccess } from '../deals/deals.types.js';
import { isOpen } from '../deals/deal-stage.machine.js';
import {
  canMove,
  CONTRACT_TYPE_FOR,
  isDraft,
  takesDocument,
} from './contract-status.machine.js';
import { contractErrors } from './contracts.errors.js';

/**
 * Contract rules (docs/business/contracts.md). Who may write is the deal's
 * rule (DealAccess); this file holds what a contract may do.
 */
export const contractsPolicy = {
  /** §2: an open deal with an accepted offer and no contract yet. */
  assertCanCreate(state: {
    stage: DealStage;
    hasAcceptedOffer: boolean;
    hasContract: boolean;
  }): void {
    if (!isOpen(state.stage)) throw contractErrors.dealClosed();
    if (state.hasContract) throw contractErrors.exists();
    if (!state.hasAcceptedOffer) throw contractErrors.noAcceptedOffer();
  },

  assertTypeMatches(type: ContractType, dealType: ListingType): void {
    if (CONTRACT_TYPE_FOR[dealType] !== type)
      throw contractErrors.typeMismatch();
  },

  assertCurrency(given: string, dealCurrency: string): void {
    if (given !== dealCurrency) {
      throw contractErrors.currencyMismatch(dealCurrency);
    }
  },

  /** §2: a rental needs an end date; any end date is after the start. */
  assertDates(type: ContractType, startDate: Date, endDate: Date | null): void {
    if (type === ContractType.RENTAL && !endDate) {
      throw contractErrors.endDateRequired();
    }
    if (endDate && endDate.getTime() <= startDate.getTime()) {
      throw contractErrors.datesInvalid();
    }
  },

  /** §3: edits and deletes only in DRAFT. */
  assertDraft(status: ContractStatus): void {
    if (!isDraft(status)) throw contractErrors.notDraft();
  },

  /**
   * §3: the agent's moves. SIGNED needs the PDF and a signing date not in
   * the future, and an open deal at CONTRACT (it wins the deal);
   * TERMINATED needs a reason.
   */
  assertAgentMove(
    contract: {
      type: ContractType;
      status: ContractStatus;
      documentId: string | null;
    },
    to: ContractStatus,
    input: { signedAt: Date | null; terminationReason: string | null },
    dealStage: DealStage,
    now: Date,
  ): void {
    if (!canMove(contract.type, contract.status, to, 'agent')) {
      throw contractErrors.invalidTransition(contract.status, to);
    }
    if (to === ContractStatus.SIGNED) {
      if (dealStage !== DealStage.CONTRACT) throw contractErrors.dealClosed();
      if (!contract.documentId) throw contractErrors.documentRequired();
      if (!input.signedAt || input.signedAt.getTime() > now.getTime()) {
        throw contractErrors.signedAtInvalid();
      }
    }
    if (to === ContractStatus.TERMINATED && !input.terminationReason?.trim()) {
      throw contractErrors.terminationReasonRequired();
    }
  },

  assertTakesDocument(status: ContractStatus): void {
    if (!takesDocument(status)) throw contractErrors.documentLocked();
  },

  /** §1: the PDF is downloaded by the deal agent or an admin only. */
  canDownload(access: DealAccess): boolean {
    return access !== 'listing-agent';
  },
};
