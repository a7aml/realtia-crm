import { Injectable } from '@nestjs/common';
import { AuditSource } from '../../generated/prisma/client.js';
import type { AuditContext } from '../../common/auth/request-context.decorator.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { AuditRepository } from './audit.repository.js';

/** Plain field values only, so a snapshot is always valid JSON. */
export type AuditSnapshot = Record<string, string | number | boolean | null>;

export interface AuditEntry {
  action: string;
  entityType: string;
  /** Null only for a failed sign-in with an unknown email (audit-log.md §2). */
  entityId: string | null;
  before?: AuditSnapshot | null;
  after?: AuditSnapshot | null;
}

// Never stored in an audit log, whatever a caller passes (security rules §12).
const SECRET_FIELDS = new Set([
  'password',
  'passwordHash',
  'temporaryPassword',
  'newPassword',
  'currentPassword',
  'token',
  'tokenHash',
]);

function withoutSecrets(
  snapshot: AuditSnapshot | null | undefined,
): AuditSnapshot | null {
  if (!snapshot) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(snapshot).filter(([field]) => !SECRET_FIELDS.has(field)),
  );
}

/** Append-only audit trail of write actions (docs/business/admin.md §1). */
@Injectable()
export class AuditService {
  constructor(private readonly audit: AuditRepository) {}

  /**
   * Pass the transaction handle so the row commits (or rolls back) with
   * the change it describes.
   */
  record(
    context: AuditContext,
    entry: AuditEntry,
    db?: DbClient,
  ): Promise<void> {
    return this.audit.create(
      {
        actorId: context.actorId,
        requestId: context.requestId,
        ipAddress: context.ipAddress,
        source: context.source ?? AuditSource.USER,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        changes: {
          before: withoutSecrets(entry.before),
          after: withoutSecrets(entry.after),
        },
      },
      db,
    );
  }
}
