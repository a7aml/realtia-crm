import { Injectable, Logger } from '@nestjs/common';
import { systemContext } from '../../common/auth/request-context.decorator.js';
import { NotificationType } from '../../generated/prisma/client.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

/** Offers expired per transaction, so one run never holds long locks. */
const BATCH_SIZE = 200;

interface ExpiredRow {
  id: string;
  dealId: string;
  expiresAt: Date;
}

/**
 * The expiry job (offers.md §4): PENDING offers past `expiresAt` become
 * EXPIRED, with an audit row and a notification to the deal agent each. Idempotent: an expired offer is no longer
 * PENDING, so a retried or repeated run changes nothing. SKIP LOCKED lets an
 * agent's answer in progress win; that offer is picked up next run if it
 * is still pending.
 */
@Injectable()
export class OfferExpiryService {
  private readonly logger = new Logger(OfferExpiryService.name);

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async expireDue(now: Date, correlationId: string | null): Promise<number> {
    let total = 0;
    for (;;) {
      const expired = await this.transactions.run(async (tx) => {
        const rows = await tx.$queryRaw<ExpiredRow[]>`
          UPDATE offers SET status = 'EXPIRED', "respondedAt" = ${now},
                 "updatedAt" = ${now}
          WHERE id IN (
            SELECT id FROM offers
            WHERE status = 'PENDING' AND "expiresAt" <= ${now}
            ORDER BY "expiresAt"
            LIMIT ${BATCH_SIZE}
            FOR UPDATE SKIP LOCKED)
          RETURNING id, "dealId", "expiresAt"`;
        for (const row of rows) {
          await this.audit.record(
            systemContext(correlationId),
            {
              action: 'offer.expired',
              entityType: 'Offer',
              entityId: row.id,
              before: { status: 'PENDING', dealId: row.dealId },
              after: {
                status: 'EXPIRED',
                dealId: row.dealId,
                expiresAt: row.expiresAt.toISOString(),
              },
            },
            tx,
          );
          // notifications.md §2: the deal agent; once per offer (retries).
          const agent = await this.notifications.dealAgent(tx, row.dealId);
          if (agent) {
            await this.notifications.notify(tx, {
              userId: agent.userId,
              actorId: null,
              type: NotificationType.OFFER_UPDATED,
              title: `An offer on ${agent.propertyTitle} expired`,
              link: `/deals/${row.dealId}`,
              dedupeKey: `offer-expired:${row.id}`,
            });
          }
          // client-portal.md §4: and the deal's client.
          await this.notifications.notifyDealClient(tx, {
            dealId: row.dealId,
            actorId: null,
            type: NotificationType.OFFER_UPDATED,
            title: (title) => `An offer on ${title} expired`,
            dedupeKey: `offer-expired-client:${row.id}`,
          });
          // owner-portal.md §4: and the listing's owner.
          await this.notifications.notifyDealOwner(tx, {
            dealId: row.dealId,
            actorId: null,
            type: NotificationType.OFFER_UPDATED,
            title: (title) => `An offer on ${title} expired`,
            dedupeKey: `offer-expired-owner:${row.id}`,
          });
        }
        return rows.length;
      });
      total += expired;
      if (expired < BATCH_SIZE) break;
    }
    if (total > 0) {
      this.logger.log({ expired: total, correlationId }, 'Offers expired');
    }
    return total;
  }
}
