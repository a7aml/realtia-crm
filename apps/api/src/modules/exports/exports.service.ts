import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { type Export, ExportStatus } from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  type BuildExportJobData,
  EXPORTS_QUEUE,
  ExportJobName,
} from '../../queues/queue.constants.js';
import { AuditService } from '../audit/audit.service.js';
import { ReportContextService } from '../reports/report-context.service.js';
import type { CreateExportDto } from './dto/create-export.dto.js';
import type { ExportDownloadDto, ExportDto } from './dto/export.dto.js';
import { exportErrors } from './exports.errors.js';

/** reports.md §4: 5 exports per hour per user. */
export const EXPORTS_PER_HOUR = 5;
/** reports.md §4: download links work for 5 minutes. */
export const DOWNLOAD_TTL_SECONDS = 5 * 60;
const LIST_LIMIT = 50;

const toDto = (row: Export): ExportDto => ({
  id: row.id,
  reportType: row.reportType,
  filters: row.filters as Record<string, string>,
  status: row.status,
  rowCount: row.rowCount,
  error: row.error,
  createdAt: row.createdAt.toISOString(),
  completedAt: row.completedAt?.toISOString() ?? null,
  expiresAt: row.expiresAt?.toISOString() ?? null,
});

/** Requests, lists and downloads a user's own exports (reports.md §4). */
@Injectable()
export class ExportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly contexts: ReportContextService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    @InjectQueue(EXPORTS_QUEUE) private readonly queue: Queue,
  ) {}

  async create(
    input: CreateExportDto,
    context: RequestContext,
  ): Promise<ExportDto> {
    const { reportType, ...filters } = input;
    // Refuse at once what the job would refuse: admin-only reports, bad periods.
    await this.contexts.resolve(context.actorId, reportType, filters);
    const stored = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== undefined),
    );
    const created = await this.transactions.run(async (tx) => {
      // One request at a time per user, so the hourly count cannot be raced.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`export:${context.actorId}`}))`;
      const recent = await tx.export.count({
        where: {
          userId: context.actorId,
          createdAt: { gt: new Date(Date.now() - 3_600_000) },
        },
      });
      if (recent >= EXPORTS_PER_HOUR) {
        throw exportErrors.rateLimited(EXPORTS_PER_HOUR);
      }
      const row = await tx.export.create({
        data: { userId: context.actorId, reportType, filters: stored },
      });
      await this.audit.record(
        context,
        {
          action: 'export.requested',
          entityType: 'export',
          entityId: row.id,
          after: { reportType, filters: JSON.stringify(stored) },
        },
        tx,
      );
      return row;
    });
    const data: BuildExportJobData = {
      exportId: created.id,
      meta: { correlationId: context.requestId },
    };
    await this.queue.add(ExportJobName.BUILD, data, {
      jobId: `${ExportJobName.BUILD}-${created.id}`,
    });
    return toDto(created);
  }

  /** §4: only the user's own exports, admins included. */
  async list(userId: string): Promise<ExportDto[]> {
    const rows = await this.prisma.export.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LIST_LIMIT,
    });
    return rows.map(toDto);
  }

  async download(userId: string, id: string): Promise<ExportDownloadDto> {
    // Someone else's export is "not found", never "forbidden".
    const row = await this.prisma.export.findFirst({
      where: { id, userId },
      select: { status: true, storageKey: true },
    });
    if (!row) throw exportErrors.notFound();
    if (row.status === ExportStatus.EXPIRED) throw exportErrors.expired();
    if (row.status !== ExportStatus.READY || !row.storageKey) {
      throw exportErrors.notReady();
    }
    return {
      url: this.storage.privateDocumentUrl(
        row.storageKey,
        DOWNLOAD_TTL_SECONDS,
      ),
      expiresAt: new Date(
        Date.now() + DOWNLOAD_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }
}
