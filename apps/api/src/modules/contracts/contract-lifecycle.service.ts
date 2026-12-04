import { Injectable, Logger } from '@nestjs/common';
import { NotificationType, Prisma } from '../../generated/prisma/client.js';
import { systemContext } from '../../common/auth/request-context.decorator.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const DAY_MS = 86_400_000;

interface ChangedRow {
  id: string;
  dealId: string;
  endDate: Date | null;
}

export interface LifecycleResult {
  activated: number;
  expired: number;
  reminded60: number;
  reminded30: number;
}

export const changedCount = (result: LifecycleResult): number =>
  result.activated + result.expired + result.reminded60 + result.reminded30;

/**
 * The daily rental job (contracts.md §3), as the system:
 *   SIGNED → ACTIVE once the start date has come;
 *   ACTIVE → EXPIRED once the end date has passed;
 *   a reminder 60 and 30 days before the end date.
 * Expiry and reminders notify the deal agent (notifications.md §2).
 * Idempotent: each step only picks rows still in the state it changes, and
 * reminders are stamped (reminded60At / reminded30At), so a retried or
 * repeated run changes nothing. SKIP LOCKED leaves rows an agent is editing.
 */
@Injectable()
export class ContractLifecycleService {
  private readonly logger = new Logger(ContractLifecycleService.name);

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async run(now: Date, correlationId: string | null): Promise<LifecycleResult> {
    const in30 = new Date(now.getTime() + 30 * DAY_MS);
    const in60 = new Date(now.getTime() + 60 * DAY_MS);
    const result: LifecycleResult = {
      activated: await this.step(
        correlationId,
        'contract.activated',
        { status: 'SIGNED' },
        { status: 'ACTIVE' },
        (tx) => tx.$queryRaw<ChangedRow[]>`
          UPDATE contracts SET status = 'ACTIVE', "updatedAt" = ${now}
          WHERE id IN (
            SELECT id FROM contracts
            WHERE type = 'RENTAL' AND status = 'SIGNED' AND "startDate" <= ${now}
            FOR UPDATE SKIP LOCKED)
          RETURNING id, "dealId", "endDate"`,
        (row, tx) => this.notifyParties(row, tx, 'activated'),
      ),
      expired: await this.step(
        correlationId,
        'contract.expired',
        { status: 'ACTIVE' },
        { status: 'EXPIRED' },
        (tx) => tx.$queryRaw<ChangedRow[]>`
          UPDATE contracts SET status = 'EXPIRED', "updatedAt" = ${now}
          WHERE id IN (
            SELECT id FROM contracts
            WHERE type = 'RENTAL' AND status = 'ACTIVE' AND "endDate" < ${now}
            FOR UPDATE SKIP LOCKED)
          RETURNING id, "dealId", "endDate"`,
        async (row, tx) => {
          await this.notifyAgent(
            row,
            tx,
            'expired',
            (title) => `The rental contract for ${title} has expired`,
          );
          await this.notifyParties(row, tx, 'ended');
        },
      ),
      // 60 days: only while more than 30 remain, so a short notice gets the
      // 30-day reminder alone, never two at once.
      reminded60: await this.reminder(correlationId, 60, (tx) =>
        this.stamp(tx, Prisma.sql`"reminded60At"`, now, in30, in60),
      ),
      reminded30: await this.reminder(correlationId, 30, (tx) =>
        this.stamp(tx, Prisma.sql`"reminded30At"`, now, now, in30),
      ),
    };
    if (changedCount(result) > 0) {
      this.logger.log({ ...result, correlationId }, 'Rental contracts updated');
    }
    return result;
  }

  /** Rentals ending in (from, to], not yet reminded: stamped and returned. */
  private stamp(
    tx: DbClient,
    column: Prisma.Sql,
    now: Date,
    from: Date,
    to: Date,
  ): Promise<ChangedRow[]> {
    return tx.$queryRaw<ChangedRow[]>`
      UPDATE contracts SET ${column} = ${now}
      WHERE id IN (
        SELECT id FROM contracts
        WHERE type = 'RENTAL' AND status IN ('SIGNED', 'ACTIVE')
          AND ${column} IS NULL
          AND "endDate" > ${from} AND "endDate" <= ${to}
        FOR UPDATE SKIP LOCKED)
      RETURNING id, "dealId", "endDate"`;
  }

  private reminder(
    correlationId: string | null,
    daysBefore: number,
    change: (tx: DbClient) => Promise<ChangedRow[]>,
  ): Promise<number> {
    return this.step(
      correlationId,
      'contract.end_reminder',
      null,
      { daysBefore },
      change,
      (row, tx) =>
        this.notifyAgent(
          row,
          tx,
          `ends-in-${daysBefore}`,
          (title) =>
            `The rental contract for ${title} ends in ${daysBefore} days`,
        ),
    );
  }

  /** One change and its audit rows, in one transaction. */
  private step(
    correlationId: string | null,
    action: string,
    before: Record<string, string> | null,
    after: Record<string, string | number>,
    change: (tx: DbClient) => Promise<ChangedRow[]>,
    notify?: (row: ChangedRow, tx: DbClient) => Promise<void>,
  ): Promise<number> {
    return this.transactions.run(async (tx) => {
      const rows = await change(tx);
      for (const row of rows) {
        await this.audit.record(
          systemContext(correlationId),
          {
            action,
            entityType: 'Contract',
            entityId: row.id,
            before: before && { ...before, dealId: row.dealId },
            after: {
              ...after,
              dealId: row.dealId,
              endDate: row.endDate?.toISOString() ?? null,
            },
          },
          tx,
        );
        if (notify) await notify(row, tx);
      }
      return rows.length;
    });
  }

  /**
   * client-portal.md and owner-portal.md §4: the deal's client and the
   * listing's owner, once per contract and event.
   */
  private async notifyParties(
    row: ChangedRow,
    tx: DbClient,
    words: 'activated' | 'ended',
  ): Promise<void> {
    await this.notifications.notifyDealClient(tx, {
      dealId: row.dealId,
      actorId: null,
      type: NotificationType.CONTRACT_UPDATED,
      title: (title) => `Your contract for ${title} was ${words}`,
      dedupeKey: `contract-client-${words}:${row.id}`,
    });
    // owner-portal.md §4: and the listing's owner.
    await this.notifications.notifyDealOwner(tx, {
      dealId: row.dealId,
      actorId: null,
      type: NotificationType.CONTRACT_UPDATED,
      title: (title) => `The contract for ${title} was ${words}`,
      dedupeKey: `contract-owner-${words}:${row.id}`,
    });
  }

  /** The deal agent, once per contract and event (a retried run is silent). */
  private async notifyAgent(
    row: ChangedRow,
    tx: DbClient,
    event: string,
    title: (listing: string) => string,
  ): Promise<void> {
    const agent = await this.notifications.dealAgent(tx, row.dealId);
    if (!agent) return;
    await this.notifications.notify(tx, {
      userId: agent.userId,
      actorId: null,
      type: NotificationType.CONTRACT_UPDATED,
      title: title(agent.propertyTitle),
      link: `/deals/${row.dealId}`,
      dedupeKey: `contract-${event}:${row.id}`,
    });
  }
}
