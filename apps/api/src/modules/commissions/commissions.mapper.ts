import type { RecordScope } from '../access/record-scope.js';
import type { AuditSnapshot } from '../audit/audit.service.js';
import { isAdjustable, nextStatuses } from './commission-status.machine.js';
import type {
  CommissionDetailDto,
  CommissionDto,
} from './dto/commission-responses.dto.js';
import type {
  AdjustmentRow,
  CommissionRow,
  HistoryRow,
} from './commissions.types.js';

const iso = (date: Date | null) => date?.toISOString() ?? null;

const person = (
  id: string | null,
  firstName: string | null,
  lastName: string | null,
) => (id ? { id, firstName: firstName ?? '', lastName: lastName ?? '' } : null);

/** Actions an admin may take; agents read only (commissions.md §5). */
export function toCommissionDto(
  row: CommissionRow,
  scope: RecordScope,
): CommissionDto {
  const isAdmin = scope.kind === 'agency';
  return {
    id: row.id,
    status: row.status,
    amount: { amount: row.amount, currency: row.currency },
    rate: row.rate,
    basis: row.basis,
    wonAt: iso(row.wonAt),
    approvedAt: iso(row.approvedAt),
    paidAt: iso(row.paidAt),
    paymentReference: row.paymentReference,
    cancelledAt: iso(row.cancelledAt),
    cancelReason: row.cancelReason,
    cancelNote: row.cancelNote,
    agent: {
      id: row.agentId,
      firstName: row.agentFirstName,
      lastName: row.agentLastName,
    },
    deal: {
      id: row.dealId,
      dealType: row.dealType,
      finalValue:
        row.finalValue === null
          ? null
          : { amount: row.finalValue, currency: row.currency },
      propertyId: row.propertyId,
      propertyTitle: row.propertyTitle,
      clientName: `${row.clientFirstName} ${row.clientLastName}`,
    },
    nextStatuses: isAdmin ? nextStatuses(row.status) : [],
    canAdjust: isAdmin && isAdjustable(row.status),
  };
}

export function toCommissionDetail(
  row: CommissionRow,
  scope: RecordScope,
  adjustments: AdjustmentRow[],
  history: HistoryRow[],
): CommissionDetailDto {
  return {
    ...toCommissionDto(row, scope),
    adjustments: adjustments.map((entry) => ({
      id: entry.id,
      oldAmount: { amount: entry.oldAmount, currency: row.currency },
      newAmount: { amount: entry.newAmount, currency: row.currency },
      reason: entry.reason,
      adjustedAt: entry.adjustedAt.toISOString(),
      adjustedBy: person(
        entry.adjustedById,
        entry.adjustedByFirstName,
        entry.adjustedByLastName,
      ),
    })),
    history: history.map((entry) => ({
      id: entry.id,
      action: entry.action,
      at: entry.createdAt.toISOString(),
      by: person(entry.actorId, entry.actorFirstName, entry.actorLastName),
    })),
  };
}

/** What the audit log keeps. */
export function toAuditSnapshot(row: {
  status: string;
  amount: string;
}): AuditSnapshot {
  return { status: row.status, amount: row.amount };
}
