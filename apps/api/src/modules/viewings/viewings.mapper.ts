import type { RecordScope } from '../access/record-scope.js';
import type { AuditSnapshot } from '../audit/audit.service.js';
import type { ViewingDto } from './dto/viewing-responses.dto.js';
import { isActive, nextStatuses } from './viewing-status.machine.js';
import type { ViewingRow } from './viewings.types.js';

const MINUTE_MS = 60_000;

/**
 * The viewing as this viewer may see it. Another agent's viewing on the
 * agent's own listing keeps time, status and who booked it; the client,
 * notes and feedback are hidden (decision 2026-11-26). Admins see all.
 */
export function toViewingDto(
  row: ViewingRow,
  scope: RecordScope,
  now: Date,
): ViewingDto {
  const isMine =
    scope.kind === 'agent' && row.agentProfileId === scope.agentProfileId;
  const canSeeDetails = isMine || scope.kind === 'agency';
  const hasStarted = now.getTime() >= row.scheduledAt.getTime();
  const endsAt = new Date(
    row.scheduledAt.getTime() + row.durationMinutes * MINUTE_MS,
  );
  return {
    id: row.id,
    scheduledAt: row.scheduledAt.toISOString(),
    endsAt: endsAt.toISOString(),
    durationMinutes: row.durationMinutes,
    status: row.status,
    isMine,
    property: {
      id: row.propertyId,
      title: row.propertyTitle,
      district: row.propertyDistrict,
    },
    agent: {
      id: row.agentId,
      firstName: row.agentFirstName,
      lastName: row.agentLastName,
    },
    client: canSeeDetails
      ? {
          id: row.clientId,
          firstName: row.clientFirstName,
          lastName: row.clientLastName,
        }
      : null,
    notes: canSeeDetails ? row.notes : null,
    cancelReason: canSeeDetails ? row.cancelReason : null,
    feedback: canSeeDetails ? row.feedback : null,
    rating: canSeeDetails ? row.rating : null,
    nextStatuses: isMine ? nextStatuses(row.status, hasStarted) : [],
    canReschedule: isMine && isActive(row.status),
    canGiveFeedback: isMine && row.status === 'COMPLETED',
  };
}

/** What the audit log keeps (free text left out). */
export function toAuditSnapshot(row: ViewingRow): AuditSnapshot {
  return {
    status: row.status,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMinutes: row.durationMinutes,
    clientId: row.clientId,
    propertyId: row.propertyId,
    // On another agent's listing, the listing agent is told later
    // (Notifications); this keeps who it was for now (viewings.md §5).
    listingAgentProfileId: row.propertyAgentProfileId,
    isSharedListing: row.propertyAgentProfileId !== row.agentProfileId,
    cancelReason: row.cancelReason,
    rating: row.rating,
  };
}
