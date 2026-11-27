import { Injectable, Logger } from '@nestjs/common';
import { systemContext } from '../../common/auth/request-context.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

/** Offers expired per transaction, so one run never holds long locks. */
const BATCH_SIZE = 200;

interface ExpiredRow {
  id: string;
  dealId: string;
  expiresAt: Date;
}

/**
 * The expiry job (offers.md §4): PENDING offers past `expiresAt` become
 * EXPIRED, with an audit row each. Idempotent: an expired offer is no longer
 * PENDING, so a retried or repeated run changes nothing. SKIP LOCKED lets an
 * agent's answer in progress win; that offer is picked up next run if it
 * is still pending.
 */
@Injectable()
export class OfferExpiryService {
  private readonly logger = new Logger(OfferExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async expireDue(now: Date, correlationId: string | null): Promise<number> {
    let total = 0;
    for (;;) {
      const expired = await this.prisma.$transaction(async (tx) => {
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
