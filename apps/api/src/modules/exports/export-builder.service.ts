import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ExportStatus } from '../../generated/prisma/client.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ReportRowsRepository } from '../reporting/report-rows.repository.js';
import { ReportingRepository } from '../reporting/reporting.repository.js';
import { ReportFiltersDto } from '../reports/dto/report-query.dto.js';
import { ReportContextService } from '../reports/report-context.service.js';
import {
  REPORT_TABLES,
  REPORT_TYPES,
  type ReportType,
  type TableRows,
} from '../reports/report-tables.js';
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
    if (!(REPORT_TYPES as readonly string[]).includes(record.reportType)) {
      throw new ExportRefused(ExportErrorCode.INVALID_FILTERS);
    }
    const type = record.reportType as ReportType;
    const filters = plainToInstance(ReportFiltersDto, record.filters ?? {});
    if (
      validateSync(filters, { whitelist: true, forbidNonWhitelisted: true })
        .length > 0
    ) {
      throw new ExportRefused(ExportErrorCode.INVALID_FILTERS);
    }
    // §4: the role and agent scope are worked out again, from the user now.
    const context = await this.contexts
      .resolve(record.userId, type, filters)
      .catch((error: unknown) => {
        if (error instanceof ForbiddenException) {
          throw new ExportRefused(ExportErrorCode.FORBIDDEN);
        }
        if (error instanceof AppException) {
          throw new ExportRefused(ExportErrorCode.INVALID_FILTERS);
        }
        throw error;
      });
    const spec = REPORT_TABLES[type];
    const now = new Date();
    const out = createWriteStream(file, { encoding: 'utf8' });
    const write = async (chunk: string) => {
      if (!out.write(chunk)) await once(out, 'drain');
    };
    try {
      await write(UTF8_BOM + csvHeader(spec.columns));
      let after: string | null = null;
      let count = 0;
      for (;;) {
        const batch: TableRows = await spec.fetch(
          { rows: this.rows, figures: this.figures },
          context,
          { kind: 'cursor', after, limit: EXPORT_BATCH_SIZE },
          now,
        );
        if (batch.rows.length === 0) break;
        count += batch.rows.length;
        if (count > MAX_EXPORT_ROWS) {
          throw new ExportRefused(ExportErrorCode.TOO_LARGE);
        }
        await write(csvRows(batch.rows, spec.columns, context.timeZone));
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

  private async fail(exportId: string, code: ExportErrorCode): Promise<void> {
    await this.prisma.export.updateMany({
      where: { id: exportId, status: ExportStatus.RUNNING },
      data: {
        status: ExportStatus.FAILED,
        error: code,
        completedAt: new Date(),
      },
    });
  }
}
