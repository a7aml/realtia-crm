import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import { AuditLogRepository } from '../src/modules/audit-log/audit-log.repository.js';
import { AuditLogService } from '../src/modules/audit-log/audit-log.service.js';
import {
  DealStage,
  ExportStatus,
  ListingType,
  OwnerType,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { ExportBuilder } from '../src/modules/exports/export-builder.service.js';
import { ExportCleanup } from '../src/modules/exports/export-cleanup.service.js';
import { ReportRowsRepository } from '../src/modules/reporting/report-rows.repository.js';
import { ReportingRepository } from '../src/modules/reporting/reporting.repository.js';
import { ReportContextService } from '../src/modules/reports/report-context.service.js';
import { FakeStorage } from './support/fake-storage.js';
import { testLeadSourceId } from './support/lead-source.js';
import {
  createTestApp,
  resetState,
  type TestContext,
} from './support/test-app.js';
import { TestBrowser } from './support/test-browser.js';
import {
  createTestAgent,
  createTestUser,
  type TestAgent,
  TEST_PASSWORD,
} from './support/test-users.js';

const HOUR_MS = 3_600_000;

interface ReportBody {
  summary: Record<string, unknown>;
  table: { rows: Record<string, unknown>[]; total: number };
}

interface ExportBody {
  id: string;
  status: ExportStatus;
  rowCount: number | null;
  error: string | null;
}

describe('Reports and CSV export (e2e)', () => {
  let context: TestContext;
  let storage: FakeStorage;
  let builder: ExportBuilder;
  let cleanup: ExportCleanup;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let admin: TestBrowser;
  let asA: TestBrowser;
  let asB: TestBrowser;

  beforeAll(async () => {
    storage = new FakeStorage();
    context = await createTestApp([{ token: StorageService, value: storage }]);
    // The worker's services, wired to the test app's providers.
    builder = new ExportBuilder(
      context.prisma,
      context.app.get(ReportContextService),
      context.app.get(ReportingRepository),
      context.app.get(ReportRowsRepository),
      storage,
      context.app.get(AuditLogService),
      context.app.get(AuditLogRepository),
      context.app.get(NotificationsService),
    );
    cleanup = new ExportCleanup(context.prisma, storage);
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function wonDeal(agent: TestAgent, title: string, value: number) {
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'O',
        lastName: title,
        phone: `+6590${String(value).slice(0, 6).padStart(6, '0')}`,
      },
    });
    const property = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: agent.profileId,
        title,
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        price: value,
        currency: 'SGD',
        addressLine: `${title} Road`,
        city: 'Singapore',
        country: 'SG',
      },
    });
    const client = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'Client',
        lastName: title,
        phone: `+6591${String(value).slice(0, 6).padStart(6, '0')}`,
        intent: 'BUY',
        assignedAgentId: agent.profileId,
      },
    });
    const closedAt = new Date(Date.now() - HOUR_MS);
    await context.prisma.deal.create({
      data: {
        clientId: client.id,
        propertyId: property.id,
        agentId: agent.profileId,
        dealType: ListingType.SALE,
        stage: DealStage.WON,
        expectedValue: value,
        finalValue: value,
        currency: 'SGD',
        closedAt,
      },
    });
  }

  const signIn = async (email: string, path?: string) => {
    const browser = await new TestBrowser(context.server).init();
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  };

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    await createTestUser(context.prisma, {
      email: 'admin@example.com',
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, 'a@example.com');
    agentB = await createTestAgent(context.prisma, 'b@example.com');
    await wonDeal(agentA, '=Formula Tower', 1_200_000);
    await wonDeal(agentB, 'Bravo Court', 800_000);
    admin = await signIn('admin@example.com', '/api/auth/admin/sign-in');
    asA = await signIn('a@example.com');
    asB = await signIn('b@example.com');
  });

  const report = async (browser: TestBrowser, path: string) => {
    const response = await browser.get(`/api/reports/${path}`);
    expect(response.status).toBe(200);
    return response.body as ReportBody;
  };

  /** Requests an export and runs its job as the worker would. */
  const exportCsv = async (
    browser: TestBrowser,
    body: Record<string, string>,
  ) => {
    const response = await browser.post('/api/exports', body);
    expect(response.status).toBe(202);
    const created = response.body as ExportBody;
    expect(created.status).toBe('QUEUED');
    await builder.build(created.id, true);
    return created.id;
  };

  const csvOf = async (exportId: string) => {
    const row = await context.prisma.export.findUniqueOrThrow({
      where: { id: exportId },
    });
    return storage.documents.get(row.storageKey ?? '')?.toString('utf8') ?? '';
  };

  describe('access (reports.md §2)', () => {
    it('lets an admin see every agent and narrow to one', async () => {
      const all = await report(admin, 'sales');
      expect(all.table.total).toBe(2);
      expect(all.summary.revenue).toEqual({
        amount: '2000000.00',
        currency: 'SGD',
      });

      const one = await report(admin, `sales?agentId=${agentB.userId}`);
      expect(one.table.rows.map((row) => row.propertyTitle)).toEqual([
        'Bravo Court',
      ]);
    });

    it('scopes an agent to their own data and ignores the agent filter', async () => {
      const own = await report(asA, 'sales');
      expect(own.table.rows.map((row) => row.propertyTitle)).toEqual([
        '=Formula Tower',
      ]);

      const tampered = await report(asA, `sales?agentId=${agentB.userId}`);
      expect(tampered.table.rows.map((row) => row.propertyTitle)).toEqual([
        '=Formula Tower',
      ]);
      expect(tampered.summary.revenue).toEqual({
        amount: '1200000.00',
        currency: 'SGD',
      });
    });

    it('keeps the agent performance report for admins', async () => {
      expect((await asA.get('/api/reports/agents')).status).toBe(403);
      const agents = await report(admin, 'agents');
      expect(agents.table.rows).toHaveLength(2);
    });

    it('opens every report to agents except agent performance', async () => {
      for (const name of [
        'sales',
        'pipeline',
        'lead-sources',
        'listings',
        'viewings',
        'commissions',
      ]) {
        expect((await asA.get(`/api/reports/${name}`)).status).toBe(200);
      }
    });

    it('refuses clients and signed-out visitors', async () => {
      await createTestUser(context.prisma, { email: 'c@example.com' });
      const client = await signIn('c@example.com');
      expect((await client.get('/api/reports/sales')).status).toBe(403);
      const anonymous = await new TestBrowser(context.server).init();
      expect((await anonymous.get('/api/reports/sales')).status).toBe(401);
    });

    it('rejects unknown reports, sorts and over-long ranges', async () => {
      expect((await admin.get('/api/reports/secrets')).status).toBe(404);

      const sort = await admin.get('/api/reports/sales?sort=password');
      expect(sort.status).toBe(400);
      expect(sort.body.code).toBe('REPORT_SORT_INVALID');

      const range = await admin.get(
        '/api/reports/sales?period=custom&from=2020-01-01&to=2026-01-01',
      );
      expect(range.status).toBe(400);
      expect(range.body.code).toBe('REPORT_INVALID_PERIOD');
    });
  });

  describe('CSV export (reports.md §4)', () => {
    it('builds a private CSV with a BOM, escaped cells and the scope applied', async () => {
      const id = await exportCsv(asA, { reportType: 'sales' });

      const row = await context.prisma.export.findUniqueOrThrow({
        where: { id },
      });
      expect(row).toMatchObject({ status: 'READY', rowCount: 1 });
      expect(row.storageKey).toMatch(/\/exports\/.+\.csv$/);
      expect(row.expiresAt!.getTime() - row.completedAt!.getTime()).toBe(
        7 * 24 * HOUR_MS,
      );
      const csv = await csvOf(id);
      expect(csv.startsWith('﻿Won on,Listing,Client,Agent')).toBe(true);
      expect(csv).toContain(",'=Formula Tower,");
      expect(csv).toContain(',1200000.00,SGD\r\n');
      expect(csv).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00/);
      expect(csv).not.toContain('Bravo Court');
    });

    it('re-checks scope in the job: stored filters are not trusted', async () => {
      const id = await exportCsv(asA, {
        reportType: 'sales',
        agentId: agentB.userId,
      });

      const csv = await csvOf(id);
      expect(csv).toContain('Formula Tower');
      expect(csv).not.toContain('Bravo Court');
    });

    it('fails the job when the user lost access after asking', async () => {
      const response = await asA.post('/api/exports', { reportType: 'sales' });
      expect(response.status).toBe(202);
      await context.prisma.user.update({
        where: { id: agentA.userId },
        data: { status: UserStatus.SUSPENDED },
      });

      await builder.build((response.body as ExportBody).id, true);

      const row = await context.prisma.export.findUniqueOrThrow({
        where: { id: (response.body as ExportBody).id },
      });
      expect(row).toMatchObject({
        status: 'FAILED',
        error: 'EXPORT_FORBIDDEN',
      });
      expect(storage.documents.size).toBe(0);
    });

    it('refuses an admin-only export to an agent at request time', async () => {
      const response = await asA.post('/api/exports', { reportType: 'agents' });
      expect(response.status).toBe(403);
      expect(await context.prisma.export.count()).toBe(0);
    });

    it('downloads only through a short-lived link, and only for its owner', async () => {
      const id = await exportCsv(asA, { reportType: 'sales' });

      const download = await asA.get(`/api/exports/${id}/download`);
      expect(download.status).toBe(200);
      const { url, expiresAt } = download.body as {
        url: string;
        expiresAt: string;
      };
      expect(url).toContain('signature=');
      const ttl = new Date(expiresAt).getTime() - Date.now();
      expect(ttl).toBeGreaterThan(4 * 60_000);
      expect(ttl).toBeLessThanOrEqual(5 * 60_000);

      // Someone else's export is not found, even for an admin.
      for (const other of [asB, admin]) {
        const response = await other.get(`/api/exports/${id}/download`);
        expect(response.status).toBe(404);
        expect(response.body.code).toBe('EXPORT_NOT_FOUND');
      }
    });

    it('lists only the user’s own exports, admins included', async () => {
      await exportCsv(asA, { reportType: 'sales' });
      await exportCsv(admin, { reportType: 'agents' });

      const mine = (await asA.get('/api/exports')).body as ExportBody[];
      const theirs = (await asB.get('/api/exports')).body as ExportBody[];
      const admins = (await admin.get('/api/exports')).body as ExportBody[];
      expect(mine).toHaveLength(1);
      expect(theirs).toHaveLength(0);
      expect(admins).toHaveLength(1);
    });

    it('says when an export is not ready yet', async () => {
      const response = await asA.post('/api/exports', { reportType: 'sales' });
      const id = (response.body as ExportBody).id;

      const download = await asA.get(`/api/exports/${id}/download`);
      expect(download.status).toBe(409);
      expect(download.body.code).toBe('EXPORT_NOT_READY');
    });

    it('allows 5 exports per hour per user', async () => {
      for (let index = 0; index < 5; index += 1) {
        expect(
          (await asA.post('/api/exports', { reportType: 'sales' })).status,
        ).toBe(202);
      }

      const sixth = await asA.post('/api/exports', { reportType: 'sales' });
      expect(sixth.status).toBe(429);
      expect(sixth.body.code).toBe('EXPORT_RATE_LIMITED');
      // Another user has their own allowance.
      expect(
        (await asB.post('/api/exports', { reportType: 'sales' })).status,
      ).toBe(202);
    });

    it('deletes expired files and marks the export EXPIRED, idempotently', async () => {
      const id = await exportCsv(asA, { reportType: 'sales' });
      await context.prisma.export.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      expect(await cleanup.run(new Date())).toBe(1);
      expect(await cleanup.run(new Date())).toBe(0);

      const row = await context.prisma.export.findUniqueOrThrow({
        where: { id },
      });
      expect(row).toMatchObject({ status: 'EXPIRED', storageKey: null });
      expect(storage.documents.size).toBe(0);
      const download = await asA.get(`/api/exports/${id}/download`);
      expect(download.status).toBe(410);
      expect(download.body.code).toBe('EXPORT_EXPIRED');
    });

    it('builds a job only once', async () => {
      const id = await exportCsv(asA, { reportType: 'sales' });

      await expect(builder.build(id, true)).resolves.toEqual({
        status: 'SKIPPED',
      });
      expect(storage.documents.size).toBe(1);
    });
  });
});
