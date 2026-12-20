import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import { randomUUID } from 'node:crypto';
import { AuditSource } from '../src/generated/prisma/client.js';
import {
  DealStage,
  ListingType,
  OfferParty,
  OwnerType,
  UserRole,
} from '../src/generated/prisma/client.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { AuditLogRepository } from '../src/modules/audit-log/audit-log.repository.js';
import { AuditLogService } from '../src/modules/audit-log/audit-log.service.js';
import { AuditRetention } from '../src/modules/audit-log/audit-retention.service.js';
import { ExportBuilder } from '../src/modules/exports/export-builder.service.js';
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

const ADMIN_EMAIL = 'admin@example.com';
const AGENT_EMAIL = 'agent@example.com';
const DAY_MS = 86_400_000;
const LOG = '/api/admin/audit-log';

interface Entry {
  id: string;
  createdAt: string;
  actor: { id: string; name: string; role: string } | null;
  action: string;
  entityType: string;
  entityId: string | null;
  record: {
    name: string | null;
    exists: boolean;
    dealId: string | null;
  } | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  source: AuditSource;
}

interface Page {
  items: Entry[];
  nextCursor: string | null;
}

describe('Audit log (e2e)', () => {
  let context: TestContext;
  const storage = new FakeStorage();
  let adminId: string;
  let agent: TestAgent;
  let admin: TestBrowser;

  beforeAll(async () => {
    context = await createTestApp([{ token: StorageService, value: storage }]);
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    adminId = await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agent = await createTestAgent(context.prisma, AGENT_EMAIL);
    admin = await new TestBrowser(context.server).init();
    await admin
      .signIn(ADMIN_EMAIL, TEST_PASSWORD, '/api/auth/admin/sign-in')
      .expect(200);
  });

  /** Rows written directly, so times and values are exact. */
  const row = (data: {
    action: string;
    entityType?: string;
    entityId?: string | null;
    actorId?: string | null;
    createdAt?: Date;
    after?: Record<string, string>;
    source?: AuditSource;
  }) =>
    context.prisma.auditLog.create({
      data: {
        action: data.action,
        entityType: data.entityType ?? 'Client',
        entityId: data.entityId === undefined ? randomUUID() : data.entityId,
        actorId: data.actorId === undefined ? adminId : data.actorId,
        createdAt: data.createdAt ?? new Date(),
        changes: { before: null, after: data.after ?? null },
        source: data.source,
      },
    });

  const page = async (query = '') => {
    const response = await admin.get(`${LOG}${query}`);
    expect(response.status).toBe(200);
    return response.body as Page;
  };

  /** Rows with no sign-in noise: only the given actions. */
  const only = async (query: string) => (await page(query)).items;

  async function dealWithOffer() {
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'O',
        lastName: 'W',
        phone: '+6590000001',
      },
    });
    const property = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: agent.profileId,
        title: 'Marina Loft',
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        price: 1_000_000,
        currency: 'SGD',
        addressLine: '1 Marina Way',
        city: 'Singapore',
        country: 'SG',
      },
    });
    const client = await context.prisma.client.create({
      data: {
        firstName: 'Tan',
        lastName: 'Wei',
        phone: '+6591000001',
        intent: 'BUY',
        assignedAgentId: agent.profileId,
        leadSourceId: await testLeadSourceId(context.prisma),
      },
    });
    const deal = await context.prisma.deal.create({
      data: {
        clientId: client.id,
        propertyId: property.id,
        agentId: agent.profileId,
        dealType: ListingType.SALE,
        stage: DealStage.OFFER,
        expectedValue: 1_000_000,
        currency: 'SGD',
      },
    });
    const offer = await context.prisma.offer.create({
      data: {
        dealId: deal.id,
        madeBy: OfferParty.CLIENT,
        amount: 950_000,
        currency: 'SGD',
      },
    });
    return { client, deal, offer };
  }

  describe('access (audit-log.md §3)', () => {
    it('is for admins only', async () => {
      const asAgent = await new TestBrowser(context.server).init();
      await asAgent.signIn(AGENT_EMAIL, TEST_PASSWORD).expect(200);
      expect((await asAgent.get(LOG)).status).toBe(403);
      expect((await asAgent.get(`${LOG}/actors`)).status).toBe(403);
      const anonymous = await new TestBrowser(context.server).init();
      expect((await anonymous.get(LOG)).status).toBe(401);
    });

    it('has no way to change or delete a row', async () => {
      const entry = await row({ action: 'client.created' });
      for (const call of [
        admin.patch(`${LOG}/${entry.id}`, {}),
        admin.delete(`${LOG}/${entry.id}`),
        admin.post(LOG, {}),
      ]) {
        expect((await call).status).toBe(404);
      }
    });
  });

  describe('security events (audit-log.md §2)', () => {
    it('records a successful sign-in with the user as actor', async () => {
      const [entry] = await only('?action=auth.signed_in');
      expect(entry).toMatchObject({
        entityType: 'User',
        entityId: adminId,
        actor: { id: adminId, role: 'ADMIN' },
      });
    });

    it('records failed sign-ins with the typed email and never the password', async () => {
      const browser = await new TestBrowser(context.server).init();
      await browser.signIn(AGENT_EMAIL, 'wrong-password-123').expect(401);
      await browser
        .signIn('nobody@example.com', 'wrong-password-456')
        .expect(401);

      const failed = await only('?action=auth.sign_in_failed');
      expect(failed).toHaveLength(2);
      const known = failed.find((entry) => entry.entityId === agent.userId);
      const unknown = failed.find((entry) => entry.entityId === null);
      expect(known).toMatchObject({
        actor: null,
        after: { email: AGENT_EMAIL },
      });
      expect(unknown).toMatchObject({
        actor: null,
        record: null,
        after: { email: 'nobody@example.com' },
      });
      expect(JSON.stringify(failed)).not.toContain('wrong-password');
    });

    it('records the attempt that locks an account, once', async () => {
      const browser = await new TestBrowser(context.server).init();
      for (let attempt = 0; attempt < 6; attempt += 1) {
        await browser.signIn(AGENT_EMAIL, 'wrong-password-123');
      }
      const locked = await only('?action=auth.locked');
      expect(locked).toHaveLength(1);
      expect(locked[0]).toMatchObject({ entityId: agent.userId, actor: null });
    });

    it('records a refresh token used twice', async () => {
      const browser = await new TestBrowser(context.server).init();
      const signIn = await browser
        .signIn(AGENT_EMAIL, TEST_PASSWORD)
        .expect(200);
      const cookies = signIn.headers['set-cookie'] as unknown as string[];
      const stolen = cookies.find((cookie) =>
        cookie.startsWith('realtia_rt='),
      )!;
      await browser.post('/api/auth/refresh').expect(200);
      // The old token again, from "another device".
      const attacker = await new TestBrowser(context.server).init();
      const reused = await attacker
        .post('/api/auth/refresh')
        .set('cookie', stolen.split(';')[0]);
      expect(reused.status).toBe(401);

      const [entry] = await only('?action=auth.token_reuse');
      expect(entry).toMatchObject({ entityId: agent.userId, actor: null });
    });
  });

  describe('filters (audit-log.md §4)', () => {
    it('filters by actor, system, record type, action and period', async () => {
      const old = new Date(Date.now() - 400 * DAY_MS);
      await row({ action: 'client.created', actorId: agent.userId });
      await row({
        action: 'offer.expired',
        entityType: 'Offer',
        actorId: null,
      });
      await row({ action: 'property.updated', entityType: 'Property' });
      await row({ action: 'client.updated', createdAt: old });

      const byAgent = await only(`?actorId=${agent.userId}`);
      expect(byAgent.map((entry) => entry.action)).toEqual(['client.created']);
      const system = await only('?actorId=system&action=offer.expired');
      expect(system.map((entry) => entry.actor)).toEqual([null]);
      const properties = await only('?entityType=Property');
      expect(properties.map((entry) => entry.action)).toEqual([
        'property.updated',
      ]);
      // "This month" leaves out the old row; a custom range finds it.
      expect(await only('?action=client.updated')).toHaveLength(0);
      const day = old.toISOString().slice(0, 10);
      const ranged = await only(
        `?period=custom&from=${day}&to=${day}&action=client.updated`,
      );
      expect(ranged).toHaveLength(1);
      // A record's History link asks for its whole history.
      expect(await only('?period=all-time&action=client.updated')).toHaveLength(
        1,
      );
      const combined = await only(
        `?actorId=${adminId}&entityType=Client&action=client.created`,
      );
      expect(combined).toHaveLength(0);
    });

    it('filters by source and shows it on every entry (ai-assistant.md §6)', async () => {
      await row({ action: 'task.created', entityType: 'Task' });
      await row({
        action: 'viewing.created',
        entityType: 'Viewing',
        actorId: agent.userId,
        source: AuditSource.AI_ASSISTANT,
      });

      const viaAi = await only('?source=AI_ASSISTANT');
      expect(viaAi.map((entry) => [entry.action, entry.source])).toEqual([
        ['viewing.created', 'AI_ASSISTANT'],
      ]);
      // Still the agent's action: the agent stays the actor.
      expect(viaAi[0].actor?.id).toBe(agent.userId);
      const byUser = await only('?source=USER&action=task.created');
      expect(byUser.map((entry) => entry.source)).toEqual(['USER']);
      expect((await admin.get(`${LOG}?source=ROBOT`)).status).toBe(400);
    });

    it('pages newest first without gaps or repeats, even within one instant', async () => {
      const at = new Date();
      await context.prisma.auditLog.createMany({
        data: Array.from({ length: 120 }, (_, index) => ({
          action: 'client.updated',
          entityType: 'Client',
          entityId: randomUUID(),
          actorId: adminId,
          createdAt: index < 60 ? at : new Date(at.getTime() - index),
          changes: {},
        })),
      });
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const query: string = `?action=client.updated${cursor ? `&after=${cursor}` : ''}`;
        const result = await page(query);
        seen.push(...result.items.map((entry) => entry.id));
        cursor = result.nextCursor;
        pages += 1;
      } while (cursor);
      expect(pages).toBe(3);
      expect(new Set(seen).size).toBe(120);
      const times = (
        await context.prisma.auditLog.findMany({
          where: { id: { in: seen } },
          select: { id: true, createdAt: true },
        })
      ).reduce(
        (map, entry) => map.set(entry.id, entry.createdAt.getTime()),
        new Map<string, number>(),
      );
      const ordered = seen.map((id) => times.get(id)!);
      expect(ordered).toEqual([...ordered].sort((a, b) => b - a));
    });

    it('rejects a bad cursor and an upside-down period', async () => {
      const cursor = await admin.get(`${LOG}?after=${randomUUID()}`);
      expect(cursor.body.code).toBe('AUDIT_LOG_CURSOR_INVALID');
      const period = await admin.get(
        `${LOG}?period=custom&from=2026-05-10&to=2026-05-01`,
      );
      expect(period.status).toBe(400);
      expect(period.body.code).toBe('AUDIT_LOG_INVALID_PERIOD');
      expect((await admin.get(`${LOG}?entityType=Secrets`)).status).toBe(400);
    });

    it('lists the people who appear as actors', async () => {
      await row({ action: 'client.created', actorId: agent.userId });
      const response = await admin.get(`${LOG}/actors`);
      expect(response.status).toBe(200);
      expect(response.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: agent.userId, role: 'AGENT' }),
          expect.objectContaining({ id: adminId, role: 'ADMIN' }),
        ]),
      );
    });
  });

  describe('records (audit-log.md §4–5)', () => {
    it('names records, flags deleted ones, and links offers to their deal', async () => {
      const { client, deal, offer } = await dealWithOffer();
      await row({ action: 'client.created', entityId: client.id });
      await row({
        action: 'offer.created',
        entityType: 'Offer',
        entityId: offer.id,
      });
      const gone = await row({ action: 'owner.deleted', entityType: 'Owner' });

      const items = await only('?entityType=Client');
      expect(items[0]?.record).toEqual({
        name: 'Tan Wei',
        exists: true,
        dealId: null,
      });
      const offers = await only('?entityType=Offer');
      expect(offers[0]?.record).toMatchObject({
        name: 'Offer on Marina Loft',
        dealId: deal.id,
      });
      const owners = await only('?entityType=Owner');
      expect(owners.find((entry) => entry.id === gone.id)?.record).toBeNull();

      await context.prisma.client.update({
        where: { id: client.id },
        data: { deletedAt: new Date() },
      });
      const deleted = await only('?entityType=Client');
      expect(deleted[0]?.record).toMatchObject({
        name: 'Tan Wei',
        exists: false,
      });
    });

    it('shows a deal with its offers, but not other records', async () => {
      const { client, deal, offer } = await dealWithOffer();
      await row({
        action: 'deal.created',
        entityType: 'Deal',
        entityId: deal.id,
      });
      await row({
        action: 'offer.created',
        entityType: 'Offer',
        entityId: offer.id,
      });
      await row({ action: 'client.created', entityId: client.id });

      const history = await only(`?entityType=Deal&entityId=${deal.id}`);
      expect(history.map((entry) => entry.action).sort()).toEqual([
        'deal.created',
        'offer.created',
      ]);
    });
  });

  describe('CSV export (audit-log.md §6)', () => {
    const builder = () =>
      new ExportBuilder(
        context.prisma,
        context.app.get(ReportContextService),
        context.app.get(ReportingRepository),
        context.app.get(ReportRowsRepository),
        storage,
        context.app.get(AuditLogService),
        context.app.get(AuditLogRepository),
        context.app.get(NotificationsService),
      );

    it('exports the filtered log for an admin', async () => {
      await row({ action: 'client.created', after: { firstName: '=cmd' } });
      await row({ action: 'property.updated', entityType: 'Property' });

      const response = await admin.post('/api/exports', {
        reportType: 'audit-log',
        action: 'client.created',
      });
      expect(response.status).toBe(202);
      await builder().build(response.body.id as string, true);

      const done = await context.prisma.export.findUniqueOrThrow({
        where: { id: response.body.id as string },
      });
      expect(done).toMatchObject({ status: 'READY', rowCount: 1 });
      const csv = storage.documents.get(done.storageKey!)!.toString('utf8');
      expect(csv.startsWith('﻿Time,Actor,Actor role,Action,Record type')).toBe(
        true,
      );
      expect(csv).toContain(',client.created,Client,');
      expect(csv).toContain('"{""firstName"":""=cmd""}"');
      expect(csv).not.toContain('property.updated');
    });

    it('is refused to agents, and filters must fit the export', async () => {
      const asAgent = await new TestBrowser(context.server).init();
      await asAgent.signIn(AGENT_EMAIL, TEST_PASSWORD).expect(200);
      const agentTry = await asAgent.post('/api/exports', {
        reportType: 'audit-log',
      });
      expect(agentTry.status).toBe(403);

      const wrongForReport = await admin.post('/api/exports', {
        reportType: 'sales',
        action: 'deal.won',
      });
      expect(wrongForReport.status).toBe(400);
      expect(wrongForReport.body.code).toBe('EXPORT_INVALID_FILTERS');
      const wrongForLog = await admin.post('/api/exports', {
        reportType: 'audit-log',
        dealType: 'SALE',
      });
      expect(wrongForLog.body.code).toBe('EXPORT_INVALID_FILTERS');
    });
  });

  describe('retention (audit-log.md §7)', () => {
    it('deletes after 24 months, money rows after 7 years, idempotently', async () => {
      const ago = (months: number) => {
        const date = new Date();
        date.setUTCMonth(date.getUTCMonth() - months);
        return date;
      };
      const kept = await row({ action: 'client.updated', createdAt: ago(23) });
      const expired = await row({
        action: 'client.updated',
        createdAt: ago(25),
      });
      const money = await row({
        action: 'commission.paid',
        entityType: 'Commission',
        createdAt: ago(25),
      });
      const oldMoney = await row({
        action: 'commission.paid',
        entityType: 'Commission',
        createdAt: ago(85),
      });
      const retention = context.app.get(AuditRetention);

      expect(await retention.run(new Date())).toBe(2);
      expect(await retention.run(new Date())).toBe(0);
      const left = await context.prisma.auditLog.findMany({
        where: { id: { in: [kept.id, expired.id, money.id, oldMoney.id] } },
        select: { id: true },
      });
      expect(left.map((entry) => entry.id).sort()).toEqual(
        [kept.id, money.id].sort(),
      );
    });
  });
});
