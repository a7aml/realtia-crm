import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import {
  type DateRange,
  resolvePeriod,
} from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  LeadSourceStatsDto,
  LeadSourceStatsQueryDto,
} from './dto/lead-source.dto.js';
import { leadSourceErrors } from './lead-sources.errors.js';
import {
  isNameClash,
  LeadSourcesRepository,
} from './lead-sources.repository.js';
import type { LeadSourceRecord } from './lead-sources.types.js';

const ENTITY = 'LeadSource';

/** Won deals ÷ clients; null when there are no clients (lead-sources.md). */
export function conversionRate(
  wonDeals: number,
  clients: number,
): number | null {
  return clients === 0
    ? null
    : Math.round((wonDeals / clients) * 10_000) / 10_000;
}

const snapshot = (source: LeadSourceRecord) => ({
  name: source.name,
  isActive: source.isActive,
  sortOrder: source.sortOrder,
});

/**
 * Lead sources (docs/business/lead-sources.md). Agents read; admins manage.
 * Every write is audited in the same transaction.
 */
@Injectable()
export class LeadSourcesService {
  constructor(
    private readonly sources: LeadSourcesRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  /** Every source in order; pickers show active ones, filters show all. */
  list(): Promise<LeadSourceRecord[]> {
    return this.sources.findAll();
  }

  /** §1: the admin list with clients, won deals and conversion. */
  async stats(query: LeadSourceStatsQueryDto): Promise<LeadSourceStatsDto[]> {
    const rows = await this.sources.withStats(this.period(query));
    return rows.map((row) => ({
      ...row,
      conversionRate: conversionRate(row.wonDeals, row.clients),
    }));
  }

  /** A new choice must be active (inactive ones stay on existing clients). */
  isSelectable(id: string): Promise<boolean> {
    return this.sources.isActive(id);
  }

  exists(id: string): Promise<boolean> {
    return this.sources.exists(id);
  }

  async create(
    name: string,
    context: RequestContext,
  ): Promise<LeadSourceRecord> {
    return this.transactions.run(async (tx) => {
      const id = await this.mapClash(this.sources.create(name, tx));
      const after = await this.found(id, tx);
      await this.record(context, 'lead_source.created', id, null, after, tx);
      return after;
    });
  }

  /** §1: same validation as create; clients show the new name. */
  rename(id: string, name: string, context: RequestContext) {
    return this.change(
      id,
      'lead_source.renamed',
      context,
      async (before, tx) => {
        if (before.isSystem) throw leadSourceErrors.protectedSource();
        await this.mapClash(this.sources.update(id, { name }, tx));
      },
    );
  }

  setActive(id: string, isActive: boolean, context: RequestContext) {
    const action = isActive
      ? 'lead_source.reactivated'
      : 'lead_source.deactivated';
    return this.change(id, action, context, async (before, tx) => {
      if (before.isSystem && !isActive)
        throw leadSourceErrors.protectedSource();
      await this.sources.update(id, { isActive }, tx);
    });
  }

  /** §1: only a source no client uses; otherwise deactivate it. */
  async delete(id: string, context: RequestContext): Promise<void> {
    await this.transactions.run(async (tx) => {
      const before = await this.sources.lock(id, tx);
      if (!before) throw leadSourceErrors.notFound();
      if (before.isSystem) throw leadSourceErrors.protectedSource();
      const clients = await this.sources.countClients(id, tx);
      if (clients > 0) throw leadSourceErrors.inUse(clients);
      await this.sources.delete(id, tx);
      await this.record(context, 'lead_source.deleted', id, before, null, tx);
    });
  }

  /** §1: the whole list in its new order, in one transaction. */
  async reorder(
    ids: string[],
    context: RequestContext,
  ): Promise<LeadSourceRecord[]> {
    await this.transactions.run(async (tx) => {
      const existing = await this.sources.lockAll(tx);
      const wanted = new Set(ids);
      if (
        existing.length !== ids.length ||
        existing.some((id) => !wanted.has(id))
      ) {
        throw leadSourceErrors.orderInvalid();
      }
      await this.sources.setOrder(ids, tx);
      await this.audit.record(
        context,
        {
          action: 'lead_source.reordered',
          entityType: ENTITY,
          entityId: ids[0] ?? '',
          after: { order: ids.join(',') },
        },
        tx,
      );
    });
    return this.sources.findAll();
  }

  private async change(
    id: string,
    action: string,
    context: RequestContext,
    work: (before: LeadSourceRecord, tx: DbClient) => Promise<void>,
  ): Promise<LeadSourceRecord> {
    return this.transactions.run(async (tx) => {
      const before = await this.sources.lock(id, tx);
      if (!before) throw leadSourceErrors.notFound();
      await work(before, tx);
      const after = await this.found(id, tx);
      await this.record(context, action, id, before, after, tx);
      return after;
    });
  }

  private async found(id: string, tx: DbClient): Promise<LeadSourceRecord> {
    const source = await this.sources.findById(id, tx);
    if (!source) throw leadSourceErrors.notFound();
    return source;
  }

  private async mapClash<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      if (isNameClash(error)) throw leadSourceErrors.duplicate();
      throw error;
    }
  }

  private record(
    context: RequestContext,
    action: string,
    id: string,
    before: LeadSourceRecord | null,
    after: LeadSourceRecord | null,
    tx: DbClient,
  ) {
    return this.audit.record(
      context,
      {
        action,
        entityType: ENTITY,
        entityId: id,
        before: before && snapshot(before),
        after: after && snapshot(after),
      },
      tx,
    );
  }

  private period(query: LeadSourceStatsQueryDto): DateRange {
    if (query.period === 'custom' && (!query.from || !query.to)) {
      throw leadSourceErrors.invalidPeriod(
        'A custom range needs a start and an end date.',
      );
    }
    try {
      return resolvePeriod(
        { preset: query.period, from: query.from, to: query.to },
        new Date(),
        this.config.agency.timeZone,
      );
    } catch {
      throw leadSourceErrors.invalidPeriod(
        'The end date must not be before the start date.',
      );
    }
  }
}
