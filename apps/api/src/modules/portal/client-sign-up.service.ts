import { Injectable } from '@nestjs/common';
import { ClientStatus } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { AuditContext } from '../../common/auth/request-context.decorator.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';

/** client-portal.md decisions: new portal clients come from the website. */
const SIGN_UP_SOURCE = 'Website';
const FALLBACK_SOURCE = 'Other';

/**
 * client-portal.md §1: a client who signs up gets a client record at once,
 * in the sign-up transaction. If an agent already has an unlinked record
 * with the same email, the account is linked to it (no duplicate, and it
 * keeps that record's agent); otherwise a new LEAD with no agent is created
 * and waits in the admin's Unassigned work.
 */
@Injectable()
export class ClientSignUp {
  constructor(private readonly audit: AuditService) {}

  async attach(user: AuthUser, context: AuditContext, db: DbClient) {
    const existing = await db.client.findFirst({
      where: {
        email: { equals: user.email, mode: 'insensitive' },
        userId: null,
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (existing) {
      await db.client.update({
        where: { id: existing.id },
        data: { userId: user.id },
      });
      await this.audit.record(
        context,
        {
          action: 'client.portal_linked',
          entityType: 'Client',
          entityId: existing.id,
          after: { userId: user.id, by: 'sign-up' },
        },
        db,
      );
      return existing.id;
    }
    const source =
      (await db.leadSource.findFirst({
        where: { name: SIGN_UP_SOURCE, isActive: true },
        select: { id: true },
      })) ??
      (await db.leadSource.findFirst({
        where: { name: FALLBACK_SOURCE },
        select: { id: true },
      })) ??
      (await db.leadSource.findFirstOrThrow({
        orderBy: { sortOrder: 'asc' },
        select: { id: true },
      }));
    const created = await db.client.create({
      data: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        intent: 'BUY',
        status: ClientStatus.LEAD,
        leadSourceId: source.id,
        userId: user.id,
        assignedAgentId: null,
      },
      select: { id: true },
    });
    await this.audit.record(
      context,
      {
        action: 'client.created',
        entityType: 'Client',
        entityId: created.id,
        after: {
          status: ClientStatus.LEAD,
          source: 'sign-up',
          userId: user.id,
        },
      },
      db,
    );
    return created.id;
  }
}
