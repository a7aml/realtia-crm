import type { ClientStatus } from '../../generated/prisma/client.js';
import type { AuditSnapshot } from '../audit/audit.service.js';
import type {
  ClientAgentDto,
  ClientDetailDto,
  ClientListItemDto,
} from './dto/client-responses.dto.js';
import type {
  ClientAgentRow,
  ClientListRow,
  ClientRecord,
} from './clients.types.js';

function toAgent(row: ClientAgentRow): ClientAgentDto | null {
  if (!row.agentId) return null;
  return {
    id: row.agentId,
    firstName: row.agentFirstName ?? '',
    lastName: row.agentLastName ?? '',
  };
}

export function toListItem(row: ClientListRow): ClientListItemDto {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    intent: row.intent,
    status: row.status,
    agent: toAgent(row),
    leadSourceName: row.leadSourceName,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toDetail(
  client: ClientRecord,
  nextStatuses: ClientStatus[],
): ClientDetailDto {
  return {
    id: client.id,
    firstName: client.firstName,
    lastName: client.lastName,
    email: client.email,
    phone: client.phone,
    intent: client.intent,
    status: client.status,
    lostReason: client.lostReason,
    notes: client.notes,
    agent: toAgent(client),
    leadSource: client.leadSource,
    hasPortalAccount: client.hasPortalAccount,
    preferences: client.preferences,
    nextStatuses,
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
  };
}

/** What the audit log keeps of a client (notes left out: free text). */
export function toAuditSnapshot(client: ClientRecord): AuditSnapshot {
  const preferences = client.preferences;
  return {
    firstName: client.firstName,
    lastName: client.lastName,
    email: client.email,
    phone: client.phone,
    intent: client.intent,
    status: client.status,
    lostReason: client.lostReason,
    leadSourceId: client.leadSource?.id ?? null,
    assignedAgentId: client.agentId,
    preferences: preferences ? JSON.stringify(preferences) : null,
  };
}
