import type { AuditSnapshot } from '../audit/audit.service.js';
import type {
  OwnerAgentDto,
  OwnerDetailDto,
  OwnerListItemDto,
} from './dto/owner-responses.dto.js';
import type {
  OwnerAgentRow,
  OwnerListRow,
  OwnerPropertyRow,
  OwnerRecord,
} from './owners.types.js';

function toAgent(row: OwnerAgentRow): OwnerAgentDto | null {
  if (!row.agentId) return null;
  return {
    id: row.agentId,
    firstName: row.agentFirstName ?? '',
    lastName: row.agentLastName ?? '',
  };
}

export function toListItem(row: OwnerListRow): OwnerListItemDto {
  return {
    id: row.id,
    type: row.type,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    agent: toAgent(row),
    createdAt: row.createdAt.toISOString(),
    propertyCount: row.propertyCount,
  };
}

export function toDetail(
  owner: OwnerRecord,
  properties: OwnerPropertyRow[],
): OwnerDetailDto {
  return {
    id: owner.id,
    type: owner.type,
    firstName: owner.firstName,
    lastName: owner.lastName,
    email: owner.email,
    phone: owner.phone,
    notes: owner.notes,
    agent: toAgent(owner),
    createdAt: owner.createdAt.toISOString(),
    updatedAt: owner.updatedAt.toISOString(),
    properties: properties.map((property) => ({
      id: property.id,
      title: property.title,
      status: property.status,
      listingType: property.listingType,
      price: { amount: property.price, currency: property.currency },
    })),
  };
}

/** What the audit log keeps of an owner (notes are left out: free text). */
export function toAuditSnapshot(owner: OwnerRecord): AuditSnapshot {
  return {
    type: owner.type,
    firstName: owner.firstName,
    lastName: owner.lastName,
    email: owner.email,
    phone: owner.phone,
    assignedAgentId: owner.agentId,
  };
}
