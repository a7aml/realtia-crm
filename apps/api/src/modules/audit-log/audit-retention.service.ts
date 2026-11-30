import { Injectable } from '@nestjs/common';
import { AuditLogRepository } from './audit-log.repository.js';

const RETENTION_MONTHS = 24;
const MONEY_RETENTION_YEARS = 7;
const BATCH = 5_000;

/** Months back from `now`, at the same instant (UTC calendar). */
function monthsBefore(now: Date, months: number): Date {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date;
}

/**
 * audit-log.md §7: rows older than 24 months are deleted; commission,
 * contract and offer rows after 7 years. In batches, so a large backlog
 * never holds a long lock. Idempotent: a second run finds nothing.
 */
@Injectable()
export class AuditRetention {
  constructor(private readonly logs: AuditLogRepository) {}

  async run(now: Date): Promise<number> {
    const before = monthsBefore(now, RETENTION_MONTHS);
    const moneyBefore = monthsBefore(now, MONEY_RETENTION_YEARS * 12);
    let deleted = 0;
    for (;;) {
      const count = await this.logs.deleteExpired(before, moneyBefore, BATCH);
      deleted += count;
      if (count < BATCH) return deleted;
    }
  }
}
