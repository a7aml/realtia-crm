import type { NotificationsService } from '../notifications/notifications.service.js';
import type { AuditLogRepository } from '../audit-log/audit-log.repository.js';
import type { AuditLogService } from '../audit-log/audit-log.service.js';
import { readFile } from 'node:fs/promises';
import { ForbiddenException } from '@nestjs/common';
import type { StorageService } from '../../common/storage/storage.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { ReportRowsRepository } from '../reporting/report-rows.repository.js';
import type { ReportingRepository } from '../reporting/reporting.repository.js';
import type {
  ReportContext,
  ReportContextService,
} from '../reports/report-context.service.js';
import {
  EXPORT_BATCH_SIZE,
  ExportBuilder,
  MAX_EXPORT_ROWS,
} from './export-builder.service.js';

const CONTEXT: ReportContext = {
  isAdmin: true,
  timeZone: 'Asia/Singapore',
  stuckDays: 14,
  period: {
    start: new Date('2026-11-01T00:00:00+08:00'),
    end: new Date('2026-12-01T00:00:00+08:00'),
  },
  scope: { currency: 'SGD', agentProfileId: null, dealType: null },
};

/** `total` viewing rows, handed out in cursor batches by id. */
function viewingRows(total: number) {
  return vi.fn(
    (_range, _scope, window: { after: string | null; limit: number }) => {
      const start = window.after ? Number(window.after.slice(-12)) : 0;
      const count = Math.max(Math.min(window.limit, total - start), 0);
      const rows = Array.from({ length: count }, (_, index) => ({
        id: `00000000-0000-7000-8000-${String(start + index + 1).padStart(12, '0')}`,
        scheduledAt: new Date('2026-11-10T02:00:00Z'),
        propertyTitle: '=cmd',
        clientName: 'Tan, Ah Kow',
        agentName: 'Agent',
        status: 'COMPLETED',
        rating: 4,
      }));
      return Promise.resolve({ rows, total: -1 });
    },
  );
}

function setup(total: number, resolve?: () => Promise<ReportContext>) {
  const updates: Record<string, unknown>[] = [];
  const prisma = {
    user: { findUnique: vi.fn(() => Promise.resolve({ role: 'AGENT' })) },
    export: {
      updateMany: vi.fn((args: { data: Record<string, unknown> }) => {
        updates.push(args.data);
        return Promise.resolve({ count: 1 });
      }),
      findUniqueOrThrow: vi.fn(() =>
        Promise.resolve({
          userId: 'u1',
          reportType: 'viewings',
          filters: { period: 'this-month' },
        }),
      ),
    },
  };
  const uploaded: string[] = [];
  const storage = {
    uploadPrivateFile: vi.fn(async (_folder: string, path: string) => {
      uploaded.push(await readFile(path, 'utf8'));
      return { storageKey: 'realtia/test/exports/u1/x.csv', bytes: 1 };
    }),
    deletePrivateDocument: vi.fn(() => Promise.resolve()),
  };
  const rows = { viewings: viewingRows(total) };
  const contexts = {
    resolve: vi.fn(resolve ?? (() => Promise.resolve(CONTEXT))),
  };
  const builder = new ExportBuilder(
    prisma as unknown as PrismaService,
    contexts as unknown as ReportContextService,
    {} as ReportingRepository,
    rows as unknown as ReportRowsRepository,
    storage as unknown as StorageService,
    {} as AuditLogService,
    {} as AuditLogRepository,
    { notify: vi.fn() } as unknown as NotificationsService,
  );
  return { builder, updates, uploaded, storage, rows };
}

describe('ExportBuilder', () => {
  it('writes a BOM, the header and escaped rows in batches', async () => {
    const { builder, updates, uploaded, rows } = setup(EXPORT_BATCH_SIZE + 5);

    const outcome = await builder.build('e1', false);

    expect(outcome).toEqual({
      status: 'READY',
      rowCount: EXPORT_BATCH_SIZE + 5,
    });
    expect(rows.viewings).toHaveBeenCalledTimes(3);
    const csv = uploaded[0] ?? '';
    expect(
      csv.startsWith('﻿Scheduled,Listing,Client,Agent,Status,Rating\r\n'),
    ).toBe(true);
    expect(csv).toContain(
      '2026-11-10T10:00:00+08:00,\'=cmd,"Tan, Ah Kow",Agent,COMPLETED,4\r\n',
    );
    expect(updates.at(-1)).toMatchObject({
      status: 'READY',
      rowCount: EXPORT_BATCH_SIZE + 5,
    });
  });

  it(`fails with EXPORT_TOO_LARGE above ${MAX_EXPORT_ROWS} rows`, async () => {
    const { builder, updates, storage } = setup(MAX_EXPORT_ROWS + 1);

    const outcome = await builder.build('e1', false);

    expect(outcome).toEqual({ status: 'FAILED', error: 'EXPORT_TOO_LARGE' });
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled();
    expect(updates.at(-1)).toMatchObject({
      status: 'FAILED',
      error: 'EXPORT_TOO_LARGE',
    });
  });

  it('exports exactly the maximum', async () => {
    const { builder } = setup(MAX_EXPORT_ROWS);

    await expect(builder.build('e1', false)).resolves.toEqual({
      status: 'READY',
      rowCount: MAX_EXPORT_ROWS,
    });
  });

  it('fails with EXPORT_FORBIDDEN when the user lost access', async () => {
    const { builder, storage } = setup(3, () =>
      Promise.reject(new ForbiddenException()),
    );

    await expect(builder.build('e1', false)).resolves.toEqual({
      status: 'FAILED',
      error: 'EXPORT_FORBIDDEN',
    });
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled();
  });

  it('retries a storage failure, and marks it failed on the last attempt', async () => {
    const { builder, storage, updates } = setup(3);
    storage.uploadPrivateFile.mockRejectedValue(new Error('down'));

    await expect(builder.build('e1', false)).rejects.toThrow('down');
    expect(updates.at(-1)).toMatchObject({ status: 'RUNNING' });

    await expect(builder.build('e1', true)).rejects.toThrow('down');
    expect(updates.at(-1)).toMatchObject({
      status: 'FAILED',
      error: 'EXPORT_FAILED',
    });
  });
});
