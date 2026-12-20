import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  ExportStatus,
  NotificationType,
  UserRole,
} from '../../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditSource } from '../../generated/prisma/client.js';
import { ReportRowsRepository } from '../reporting/report-rows.repository.js';
import { ReportingRepository } from '../reporting/reporting.repository.js';
import { ReportFiltersDto } from '../reports/dto/report-query.dto.js';
import { ReportContextService } from '../reports/report-context.service.js';
import {
  type Cell,
  REPORT_TABLES,
  REPORT_TYPES,
  type ReportType,
  type TableColumn,
} from '../reports/report-tables.js';
import { AuditLogRepository } from '../audit-log/audit-log.repository.js';
import { AuditLogService, toEntry } from '../audit-log/audit-log.service.js';
import {
  type AuditEntryDto,
  AuditLogFiltersDto,
} from '../audit-log/dto/audit-log.dto.js';
import { AUDIT_LOG_EXPORT } from './export-types.js';
import { csvHeader, csvRows, UTF8_BOM } from './csv.js';
import { ExportErrorCode } from './exports.errors.js';

/** reports.md §4: at most this many rows, else EXPORT_TOO_LARGE. */
export const MAX_EXPORT_ROWS = 100_000;
/** reports.md decisions: written in batches of 2,000 rows. */
export const EXPORT_BATCH_SIZE = 2_000;
/** reports.md §4: files are deleted 7 days after they are ready. */
export const EXPORT_KEEP_DAYS = 7;

/** A failure that retrying will not fix: the export is marked FAILED. */
class ExportRefused extends Error {
  constructor(readonly code: ExportErrorCode) {
    super(code);
  }
}

export type BuildOutcome =
  | { status: 'READY'; rowCount: number }
  | { status: 'FAILED'; error: ExportErrorCode }
  | { status: 'SKIPPED' };

/**
 * Builds one export in the worker (reports.md §4): re-checks the
 * requester's role and scope, writes the CSV in cursor batches to a temp
 * file, uploads it once as a private file and marks the export READY.
 */
@Injectable()
export class ExportBuilder {
  private readonly logger = new Logger(ExportBuilder.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly contexts: ReportContextService,
    private readonly figures: ReportingRepository,
    private readonly rows: ReportRowsRepository,
    private readonly storage: StorageService,
    private readonly auditLog: AuditLogService,
    private readonly auditLogs: AuditLogRepository,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Idempotent: an export already READY, FAILED or EXPIRED is skipped.
   * `lastAttempt` marks it FAILED when an unexpected error will not be
   * retried again, so it never stays RUNNING.
   */
  async build(exportId: string, lastAttempt: boolean): Promise<BuildOutcome> {
    const claimed = await this.prisma.export.updateMany({
      where: {
        id: exportId,
        status: { in: [ExportStatus.QUEUED, ExportStatus.RUNNING] },
      },
      data: { status: ExportStatus.RUNNING },
    });
    if (claimed.count === 0) return { status: 'SKIPPED' };
    const record = await this.prisma.export.findUniqueOrThrow({
      where: { id: exportId },
      select: { userId: true, reportType: true, filters: true },
    });
    const file = join(tmpdir(), `realtia-export-${exportId}.csv`);
    try {
      const rowCount = await this.writeCsv(record, file);
      const stored = await this.storage.uploadPrivateFile(
        `exports/${record.userId}`,
        file,
        'csv',
      );
      const now = new Date();
      const done = await this.prisma.export.updateMany({
        where: { id: exportId, status: ExportStatus.RUNNING },
        data: {
          status: ExportStatus.READY,
          rowCount,
          storageKey: stored.storageKey,
          completedAt: now,
          expiresAt: new Date(now.getTime() + EXPORT_KEEP_DAYS * 86_400_000),
        },
      });
      if (done.count === 0) {
        // The export changed meanwhile (e.g. its user was removed).
        await this.storage.deletePrivateDocument(stored.storageKey);
        return { status: 'SKIPPED' };
      }
      await this.notifyRequester(exportId, record, true);
      return { status: 'READY', rowCount };
    } catch (error) {
      if (error instanceof ExportRefused) {
        await this.fail(exportId, error.code);
        return { status: 'FAILED', error: error.code };
      }
      this.logger.error('Export build failed', {
        exportId,
        error: error instanceof Error ? error.message : String(error),
      });
      if (lastAttempt) await this.fail(exportId, ExportErrorCode.FAILED);
      throw error;
    } finally {
      await unlink(file).catch(() => undefined);
    }
  }

  private async writeCsv(
    record: { userId: string; reportType: string; filters: unknown },
    file: string,
  ): Promise<number> {
    const source = await this.sourceOf(record).catch((error: unknown) => {
      // §4: the role and scope are worked out again, from the user now.
      if (error instanceof ForbiddenException) {
        throw new ExportRefused(ExportErrorCode.FORBIDDEN);
      }
      if (error instanceof AppException) {
        throw new ExportRefused(ExportErrorCode.INVALID_FILTERS);
      }
      throw error;
    });
    const out = createWriteStream(file, { encoding: 'utf8' });
    const write = async (chunk: string) => {
      if (!out.write(chunk)) await once(out, 'drain');
    };
    try {
      await write(UTF8_BOM + csvHeader(source.columns));
      let after: string | null = null;
      let count = 0;
      for (;;) {
        const batch: Batch = await source.next(after, EXPORT_BATCH_SIZE);
        if (batch.rows.length === 0) break;
        count += batch.rows.length;
        if (count > MAX_EXPORT_ROWS) {
          throw new ExportRefused(ExportErrorCode.TOO_LARGE);
        }
        await write(csvRows(batch.rows, source.columns, source.timeZone));
        if (!batch.lastId) break;
        after = batch.lastId;
      }
      out.end();
      await once(out, 'finish');
      return count;
    } catch (error) {
      out.destroy();
      throw error;
    }
  }

  /** The rows to write: a report table, or the audit log (admins only). */
  private async sourceOf(record: {
    userId: string;
    reportType: string;
    filters: unknown;
  }): Promise<ExportSource> {
    if (record.reportType === AUDIT_LOG_EXPORT) {
      return this.auditLogSource(record.userId, record.filters);
    }
    if (!(REPORT_TYPES as readonly string[]).includes(record.reportType)) {
      throw new ExportRefused(ExportErrorCode.INVALID_FILTERS);
    }
    const type = record.reportType as ReportType;
    const filters = validFilters(ReportFiltersDto, record.filters);
    const context = await this.contexts.resolve(record.userId, type, filters);
    const spec = REPORT_TABLES[type];
    const now = new Date();
    return {
      columns: spec.columns,
      timeZone: context.timeZone,
      next: (after, limit) =>
        spec.fetch(
          { rows: this.rows, figures: this.figures },
          context,
          { kind: 'cursor', after, limit },
          now,
        ),
    };
  }

  private async auditLogSource(
    userId: string,
    stored: unknown,
  ): Promise<ExportSource> {
    const filters = validFilters(AuditLogFiltersDto, stored);
    // Only the role matters here (admins); the period is the audit log's own.
    const context = await this.contexts.resolve(
      userId,
      AUDIT_LOG_EXPORT,
      plainToInstance(ReportFiltersDto, {}),
    );
    const filter = await this.auditLog.filterOf(filters);
    return {
      columns: AUDIT_LOG_COLUMNS,
      timeZone: context.timeZone,
      next: async (after, limit) => {
        const rows = await this.auditLogs.list(filter, after, limit);
        const names = await this.auditLogs.recordNames(rows);
        return {
          rows: rows.map((row) => auditLogCells(toEntry(row, names))),
          lastId: rows.length === limit ? (rows.at(-1)?.id ?? null) : null,
        };
      },
    };
  }

  private async fail(exportId: string, code: ExportErrorCode): Promise<void> {
    const failed = await this.prisma.export.updateMany({
      where: { id: exportId, status: ExportStatus.RUNNING },
      data: {
        status: ExportStatus.FAILED,
        error: code,
        completedAt: new Date(),
      },
    });
    if (failed.count > 0) {
      const record = await this.prisma.export.findUniqueOrThrow({
        where: { id: exportId },
        select: { userId: true, reportType: true },
      });
      await this.notifyRequester(exportId, record, false);
    }
  }

  /** notifications.md §2: the user who asked, agents and admins alike. */
  private async notifyRequester(
    exportId: string,
    record: { userId: string; reportType: string },
    ready: boolean,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
      select: { role: true },
    });
    const name = EXPORT_NAMES[record.reportType] ?? record.reportType;
    await this.notifications.notify(this.prisma, {
      userId: record.userId,
      actorId: null,
      type: NotificationType.EXPORT_UPDATED,
      title: ready
        ? `Your ${name} export is ready`
        : `Your ${name} export failed`,
      body: ready
        ? 'Download it within 7 days.'
        : 'Open your exports to see why.',
      link: user?.role === UserRole.ADMIN ? '/admin/exports' : '/exports',
      dedupeKey: `export:${exportId}`,
    });
  }
}

/** How each export is named in a notification. */
const EXPORT_NAMES: Record<string, string> = {
  sales: 'sales report',
  pipeline: 'pipeline report',
  agents: 'agent performance report',
  'lead-sources': 'lead sources report',
  listings: 'listings report',
  viewings: 'viewings report',
  commissions: 'commissions report',
  'audit-log': 'audit log',
};

type Batch = { rows: Record<string, Cell>[]; lastId: string | null };

/** Where an export's rows come from, in cursor batches. */
interface ExportSource {
  columns: TableColumn[];
  timeZone: string;
  next(after: string | null, limit: number): Promise<Batch>;
}

/** Stored filters are re-validated, never trusted (reports.md §4). */
function validFilters<T extends object>(dto: new () => T, stored: unknown): T {
  const filters = plainToInstance(dto, stored ?? {});
  if (
    validateSync(filters, { whitelist: true, forbidNonWhitelisted: true })
      .length > 0
  ) {
    throw new ExportRefused(ExportErrorCode.INVALID_FILTERS);
  }
  return filters;
}

/** audit-log.md §6: one row per entry; before/after as JSON text. */
export const AUDIT_LOG_COLUMNS: TableColumn[] = [
  { key: 'createdAt', header: 'Time', kind: 'date' },
  { key: 'actor', header: 'Actor' },
  { key: 'actorRole', header: 'Actor role' },
  { key: 'action', header: 'Action' },
  { key: 'entityType', header: 'Record type' },
  { key: 'entityId', header: 'Record id' },
  { key: 'recordName', header: 'Record' },
  { key: 'ipAddress', header: 'IP address' },
  { key: 'requestId', header: 'Request id' },
  { key: 'source', header: 'Source' },
  { key: 'before', header: 'Before' },
  { key: 'after', header: 'After' },
];

const json = (value: Record<string, unknown> | null): Cell =>
  value ? JSON.stringify(value) : null;

export function auditLogCells(entry: AuditEntryDto): Record<string, Cell> {
  return {
    id: entry.id,
    createdAt: new Date(entry.createdAt),
    actor: entry.actor?.name ?? 'System',
    actorRole: entry.actor?.role ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    recordName: entry.record?.name ?? null,
    ipAddress: entry.ipAddress,
    requestId: entry.requestId,
    source: entry.source === AuditSource.AI_ASSISTANT ? 'AI assistant' : 'User',
    before: json(entry.before),
    after: json(entry.after),
  };
}
