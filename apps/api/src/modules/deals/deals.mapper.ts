import type { MoneyDto } from '../../common/dto/money.dto.js';
import type { AuditSnapshot } from '../audit/audit.service.js';
import type { DealCardDto, DealDetailDto } from './dto/deal-responses.dto.js';
import { dealsPolicy } from './deals.policy.js';
import {
  agentMoves,
  isDraft,
  takesDocument,
} from '../contracts/contract-status.machine.js';
import { contractsPolicy } from '../contracts/contracts.policy.js';
import type {
  DealAccess,
  DealContractRow,
  DealDetailParts,
  DealRow,
} from './deals.types.js';

const money = (amount: string | null, currency: string): MoneyDto | null =>
  amount === null ? null : { amount, currency };

const iso = (date: Date | null): string | null => date?.toISOString() ?? null;

/** The contract as this viewer may use it (contracts.md §1, §3). */
function toContract(contract: DealContractRow, access: DealAccess) {
  const isDealAgent = access === 'deal-agent';
  const money = (amount: string) => ({ amount, currency: contract.currency });
  return {
    id: contract.id,
    type: contract.type,
    status: contract.status,
    price: money(contract.price),
    startDate: contract.startDate.toISOString(),
    endDate: iso(contract.endDate),
    signedAt: iso(contract.signedAt),
    deposit: contract.deposit === null ? null : money(contract.deposit),
    terms: contract.terms,
    terminationReason: contract.terminationReason,
    document: contract.document && {
      fileName: contract.document.fileName,
      sizeBytes: contract.document.sizeBytes,
      uploadedAt: contract.document.uploadedAt.toISOString(),
    },
    nextStatuses: isDealAgent ? agentMoves(contract.type, contract.status) : [],
    canEdit: isDealAgent && isDraft(contract.status),
    canUpload: isDealAgent && takesDocument(contract.status),
    canDownload:
      contract.document !== null && contractsPolicy.canDownload(access),
  };
}

/** A deal on the board or in the list, with what this viewer may do. */
export function toCard(row: DealRow, access: DealAccess): DealCardDto {
  return {
    id: row.id,
    stage: row.stage,
    dealType: row.dealType,
    version: row.version,
    value: money(row.finalValue ?? row.expectedValue, row.currency),
    stageChangedAt: row.stageChangedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    closedAt: iso(row.closedAt),
    lostReason: row.lostReason,
    client: {
      id: row.clientId,
      firstName: row.clientFirstName,
      lastName: row.clientLastName,
    },
    property: {
      id: row.propertyId,
      title: row.propertyTitle,
      district: row.propertyDistrict,
      status: row.propertyStatus,
    },
    agent: {
      id: row.agentId,
      firstName: row.agentFirstName,
      lastName: row.agentLastName,
    },
    nextStep: row.nextStep,
    access,
    moves: dealsPolicy.moves(access, row, {
      offerCount: row.offerCount,
      hasCounterOrPending: row.hasCounterOrPending,
      hasAcceptedOffer: row.hasAcceptedOffer,
    }),
  };
}

/** The deal page. The listing agent never sees the client's contact. */
export function toDetail(
  row: DealRow,
  access: DealAccess,
  parts: DealDetailParts,
): DealDetailDto {
  const showContact = dealsPolicy.canSeeClientContact(access);
  return {
    ...toCard(row, access),
    expectedValue: money(row.expectedValue, row.currency),
    finalValue: money(row.finalValue, row.currency),
    lostNote: row.lostNote,
    lostAtStage: row.lostAtStage,
    client: {
      id: row.clientId,
      firstName: row.clientFirstName,
      lastName: row.clientLastName,
      email: showContact ? row.clientEmail : null,
      phone: showContact ? row.clientPhone : null,
      status: row.clientStatus,
    },
    viewings: parts.viewings.map((viewing) => ({
      id: viewing.id,
      scheduledAt: viewing.scheduledAt.toISOString(),
      status: viewing.status,
      rating: viewing.rating,
      feedback: viewing.feedback,
    })),
    offers: parts.offers.map((offer) => ({
      id: offer.id,
      parentOfferId: offer.parentOfferId,
      madeBy: offer.madeBy,
      amount: { amount: offer.amount, currency: offer.currency },
      status: offer.status,
      conditions: offer.conditions,
      note: offer.note,
      expiresAt: iso(offer.expiresAt),
      respondedAt: iso(offer.respondedAt),
      createdAt: offer.createdAt.toISOString(),
    })),
    contract: parts.contract && toContract(parts.contract, access),
    commission: parts.commission && {
      id: parts.commission.id,
      amount: {
        amount: parts.commission.amount,
        currency: parts.commission.currency,
      },
      rate: parts.commission.rate,
      basis: parts.commission.basis,
      status: parts.commission.status,
    },
    history: parts.history.map((entry) => ({
      id: entry.id,
      fromStage: entry.fromStage,
      toStage: entry.toStage,
      note: entry.note,
      changedAt: entry.changedAt.toISOString(),
      changedBy:
        entry.changedById === null
          ? null
          : {
              id: entry.changedById,
              firstName: entry.changedByFirstName ?? '',
              lastName: entry.changedByLastName ?? '',
            },
    })),
  };
}

/** What the audit log keeps (free text left out). */
export function toAuditSnapshot(row: DealRow): AuditSnapshot {
  return {
    stage: row.stage,
    version: row.version,
    dealType: row.dealType,
    expectedValue: row.expectedValue,
    finalValue: row.finalValue,
    currency: row.currency,
    clientId: row.clientId,
    propertyId: row.propertyId,
    lostReason: row.lostReason,
    lostAtStage: row.lostAtStage,
  };
}
