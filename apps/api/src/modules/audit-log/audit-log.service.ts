import { Injectable } from '@nestjs/common';
import {
  type DateRange,
  resolvePeriod,
} from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { auditLogErrors } from './audit-log.errors.js';
import {
  type AuditFilter,
  AuditLogRepository,
  type AuditRow,
  type RecordName,
} from './audit-log.repository.js';
import type {
  AuditActorDto,
  AuditEntryDto,
  AuditLogFiltersDto,
  AuditLogPageDto,
  AuditLogQueryDto,
} from './dto/audit-log.dto.js';

const DAY_MS = 86_400_000;

type Changes = { before?: unknown; after?: unknown } | null;

const objectOrNull = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** Reading the audit trail (docs/business/audit-log.md). Admins only. */
@Injectable()
export class AuditLogService {
  constructor(
    private readonly logs: AuditLogRepository,
    private readonly config: AppConfigService,
  ) {}

  async list(query: AuditLogQueryDto): Promise<AuditLogPageDto> {
    if (query.after && !(await this.logs.exists(query.after))) {
      throw auditLogErrors.cursorInvalid();
    }
    const filter = await this.filterOf(query);
    // One extra row tells whether another page follows.
    const rows = await this.logs.list(
      filter,
      query.after ?? null,
      query.limit + 1,
    );
    const page = rows.slice(0, query.limit);
    const names = await this.logs.recordNames(page);
    return {
      items: page.map((row) => toEntry(row, names)),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async actors(): Promise<AuditActorDto[]> {
    return (await this.logs.actors()).map((row) => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`,
      role: row.role,
    }));
  }

  /** The filters as the repository takes them; shared with the CSV export. */
  async filterOf(filters: AuditLogFiltersDto): Promise<AuditFilter> {
    const deal = filters.entityType === 'Deal' && filters.entityId;
    return {
      range: this.range(filters),
      actorId: filters.actorId ?? null,
      // A deal's history also lists its offers, contract and commission.
      entityType: deal ? null : (filters.entityType ?? null),
      action: filters.action ?? null,
      source: filters.source ?? null,
      entityIds: deal
        ? await this.logs.dealFamily(filters.entityId!)
        : filters.entityId
          ? [filters.entityId]
          : null,
    };
  }

  private range(filters: AuditLogFiltersDto): DateRange {
    if (filters.period === 'all-time') {
      return { start: new Date(0), end: new Date(Date.now() + DAY_MS) };
    }
    if (filters.period === 'custom' && (!filters.from || !filters.to)) {
      throw auditLogErrors.invalidPeriod();
    }
    try {
      const period = resolvePeriod(
        { preset: filters.period, from: filters.from, to: filters.to },
        new Date(),
        this.config.agency.timeZone,
      );
      return { start: period.start, end: period.end };
    } catch {
      throw auditLogErrors.invalidPeriod();
    }
  }
}

export function toEntry(
  row: AuditRow,
  names: Map<string, RecordName>,
): AuditEntryDto {
  const changes = row.changes as Changes;
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    actor:
      row.actorId && row.actorFirstName !== null
        ? {
            id: row.actorId,
            name: `${row.actorFirstName} ${row.actorLastName ?? ''}`.trim(),
            role: row.actorRole ?? '',
          }
        : null,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    record: row.entityId ? (names.get(row.entityId) ?? null) : null,
    before: objectOrNull(changes?.before),
    after: objectOrNull(changes?.after),
    ipAddress: row.ipAddress,
    requestId: row.requestId,
    source: row.source,
  };
}
