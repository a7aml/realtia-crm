import {
  ActivityType,
  ClientStatus,
  DealStage,
  ListingType,
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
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
const A_EMAIL = 'agent.a@example.com';
const B_EMAIL = 'agent.b@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

interface Activity {
  id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  occurredAt: string;
  loggedBy: { id: string };
  record: { type: string; id: string } | null;
  fromClient: boolean;
  canEdit: boolean;
  canDelete: boolean;
  needsReason: boolean;
}

interface Page {
  items: Activity[];
  total: number;
  canLog: boolean;
}

describe('Activities (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ids: {
    clientOfA: string;
    ownerOfA: string;
    listingOfA: string;
    listingOfB: string;
    dealOfA: string;
  };

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function property(agent: TestAgent, ownerId: string) {
    const row = await context.prisma.property.create({
      data: {
        ownerId,
        agentId: agent.profileId,
        title: `Listing of ${agent === agentA ? 'A' : 'B'}`,
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        status: PropertyStatus.AVAILABLE,
        price: '1000000',
        currency: 'SGD',
        addressLine: '1 Road',
        city: 'Singapore',
        district: 'Novena',
        country: 'SG',
      },
    });
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, A_EMAIL);
    agentB = await createTestAgent(context.prisma, B_EMAIL);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'Owen',
        lastName: 'Ng',
        phone: '+6590000101',
        assignedAgentId: agentA.profileId,
      },
    });
    const client = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'Clara',
        lastName: 'Lee',
        phone: '+6590000201',
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agentA.profileId,
      },
    });
    ids = {
      ownerOfA: owner.id,
      clientOfA: client.id,
      listingOfA: await property(agentA, owner.id),
      listingOfB: await property(agentB, owner.id),
    } as typeof ids;
    const deal = await context.prisma.deal.create({
      data: {
        clientId: client.id,
        propertyId: ids.listingOfB,
        agentId: agentA.profileId,
        dealType: ListingType.SALE,
        stage: DealStage.NEGOTIATION,
        currency: 'SGD',
        expectedValue: '1000000',
      },
    });
    ids.dealOfA = deal.id;
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  async function log(
    browser: TestBrowser,
    record: { type: string; id: string },
    fields: object = {},
  ): Promise<Activity> {
    const response = await browser.post('/api/activities', {
      type: 'CALL',
      subject: 'Called',
      record,
      ...fields,
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as Activity;
  }

  const page = (browser: TestBrowser, type: string, id: string, extra = '') =>
    browser.get(`/api/activities?recordType=${type}&recordId=${id}${extra}`);

  /** Moves an activity's logging time back, as if logged long ago. */
  const age = (id: string, hours: number) =>
    context.prisma.activity.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - hours * HOUR_MS) },
    });

  describe('logging', () => {
    it('logs on the agent’s own records, and audits without the body', async () => {
      const a = await signIn(A_EMAIL);
      const call = await log(
        a,
        { type: 'CLIENT', id: ids.clientOfA },
        { body: 'Wants a 3-bed near MRT' },
      );
      expect(call).toMatchObject({
        type: 'CALL',
        subject: 'Called',
        body: 'Wants a 3-bed near MRT',
        loggedBy: { id: agentA.userId },
        record: { type: 'CLIENT', id: ids.clientOfA },
        canEdit: true,
        canDelete: true,
        needsReason: false,
      });
      for (const record of [
        { type: 'OWNER', id: ids.ownerOfA },
        { type: 'PROPERTY', id: ids.listingOfA },
        { type: 'DEAL', id: ids.dealOfA },
      ]) {
        await log(a, record);
      }
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'activity.created', entityId: call.id },
      });
      expect(JSON.stringify(audit.changes)).not.toContain('3-bed');
    });

    it('refuses other records, the future, empty notes and admins', async () => {
      const a = await signIn(A_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      // B's shared listing is readable, but its activities are B's.
      for (const record of [
        { type: 'PROPERTY', id: ids.listingOfB },
        { type: 'CLIENT', id: UNKNOWN_ID },
      ]) {
        const response = await a.post('/api/activities', {
          type: 'CALL',
          record,
        });
        expect(response.status).toBe(404);
        expect((response.body as { code: string }).code).toBe(
          'ACTIVITY_RECORD_NOT_FOUND',
        );
      }
      const client = { type: 'CLIENT', id: ids.clientOfA };
      const future = await a.post('/api/activities', {
        type: 'MEETING',
        occurredAt: new Date(Date.now() + HOUR_MS).toISOString(),
        record: client,
      });
      expect((future.body as { code: string }).code).toBe('ACTIVITY_IN_FUTURE');
      const note = await a.post('/api/activities', {
        type: 'NOTE',
        body: '   ',
        record: client,
      });
      expect((note.body as { code: string }).code).toBe(
        'ACTIVITY_BODY_REQUIRED',
      );
      await a.post('/api/activities', { type: 'CALL' }).expect(400);
      await admin
        .post('/api/activities', { type: 'CALL', record: client })
        .expect(403);
      expect(await context.prisma.activity.count()).toBe(0);
    });
  });

  describe('reading', () => {
    it('lists a record’s activities newest first, filtered by type', async () => {
      const a = await signIn(A_EMAIL);
      const client = { type: 'CLIENT', id: ids.clientOfA };
      const older = await log(a, client, {
        occurredAt: new Date(Date.now() - 2 * DAY_MS).toISOString(),
      });
      const newer = await log(a, client, { type: 'EMAIL' });
      const all = (await page(a, 'CLIENT', ids.clientOfA).expect(200))
        .body as Page;
      expect(all.items.map((item) => item.id)).toEqual([newer.id, older.id]);
      expect(all.canLog).toBe(true);
      const emails = (
        await page(a, 'CLIENT', ids.clientOfA, '&type=EMAIL').expect(200)
      ).body as Page;
      expect(emails.items.map((item) => item.id)).toEqual([newer.id]);
    });

    it('hides other agents’ records; admins read everything', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      await log(a, { type: 'CLIENT', id: ids.clientOfA });
      await page(b, 'CLIENT', ids.clientOfA).expect(404);
      // B is the listing agent of A's deal, and A can read B's listing:
      // neither sees the other's activities.
      await page(b, 'DEAL', ids.dealOfA).expect(404);
      await page(a, 'PROPERTY', ids.listingOfB).expect(404);
      const read = (await page(admin, 'CLIENT', ids.clientOfA).expect(200))
        .body as Page;
      expect(read.canLog).toBe(false);
      expect(read.items[0]).toMatchObject({
        canEdit: false,
        canDelete: true,
        needsReason: true,
      });
    });

    it('shows a deal its client’s activities since the deal began', async () => {
      const a = await signIn(A_EMAIL);
      const onDeal = await log(a, { type: 'DEAL', id: ids.dealOfA });
      const onClient = await log(a, { type: 'CLIENT', id: ids.clientOfA });
      const before = await log(
        a,
        { type: 'CLIENT', id: ids.clientOfA },
        { occurredAt: new Date(Date.now() - 30 * DAY_MS).toISOString() },
      );
      await context.prisma.deal.update({
        where: { id: ids.dealOfA },
        data: { createdAt: new Date(Date.now() - 7 * DAY_MS) },
      });
      const deal = (await page(a, 'DEAL', ids.dealOfA).expect(200))
        .body as Page;
      const shown = new Map(
        deal.items.map((item) => [item.id, item.fromClient]),
      );
      expect(shown).toEqual(
        new Map([
          [onDeal.id, false],
          [onClient.id, true],
        ]),
      );
      expect(shown.has(before.id)).toBe(false);
    });

    it('follows the record when it is reassigned', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const call = await log(a, { type: 'OWNER', id: ids.ownerOfA });
      await context.prisma.owner.update({
        where: { id: ids.ownerOfA },
        data: { assignedAgentId: agentB.profileId },
      });
      const moved = (await page(b, 'OWNER', ids.ownerOfA).expect(200))
        .body as Page;
      expect(moved.items[0]).toMatchObject({
        id: call.id,
        canEdit: false,
        canDelete: false,
      });
      await page(a, 'OWNER', ids.ownerOfA).expect(404);
      await a.patch(`/api/activities/${call.id}`, { subject: 'x' }).expect(404);
      // The previous agent keeps it in their own dashboard feed.
      const feed = (await a.get('/api/agent/dashboard/activity').expect(200))
        .body as { items: { id: string }[] };
      expect(feed.items.map((item) => item.id)).toContain(call.id);
    });

    it('hides the activities of a deleted record', async () => {
      const a = await signIn(A_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const call = await log(a, { type: 'OWNER', id: ids.ownerOfA });
      await context.prisma.owner.update({
        where: { id: ids.ownerOfA },
        data: { deletedAt: new Date() },
      });
      await page(a, 'OWNER', ids.ownerOfA).expect(404);
      await page(admin, 'OWNER', ids.ownerOfA).expect(404);
      await admin
        .delete(`/api/activities/${call.id}`, { reason: 'Cleanup' })
        .expect(404);
      expect(await context.prisma.activity.count()).toBe(1);
    });
  });

  describe('changing', () => {
    it('lets the author edit and delete for 24 hours only', async () => {
      const a = await signIn(A_EMAIL);
      const call = await log(a, { type: 'CLIENT', id: ids.clientOfA });
      const edited = (
        await a
          .patch(`/api/activities/${call.id}`, {
            type: 'WHATSAPP',
            subject: null,
            body: 'Sent the brochure',
          })
          .expect(200)
      ).body as Activity;
      expect(edited).toMatchObject({
        type: 'WHATSAPP',
        subject: null,
        body: 'Sent the brochure',
      });
      await a
        .patch(`/api/activities/${call.id}`, {
          occurredAt: new Date(Date.now() + DAY_MS).toISOString(),
        })
        .expect(400);
      await a
        .patch(`/api/activities/${call.id}`, { type: 'NOTE', body: null })
        .expect(400);

      await age(call.id, 25);
      const late = await a.patch(`/api/activities/${call.id}`, {
        subject: 'x',
      });
      expect(late.status).toBe(409);
      expect((late.body as { code: string }).code).toBe(
        'ACTIVITY_EDIT_WINDOW_CLOSED',
      );
      await a.delete(`/api/activities/${call.id}`).expect(409);

      const fresh = await log(a, { type: 'CLIENT', id: ids.clientOfA });
      await a.delete(`/api/activities/${fresh.id}`).expect(204);
      const actions = await context.prisma.auditLog.findMany({
        where: { entityId: { in: [call.id, fresh.id] } },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      });
      expect(actions.map((row) => row.action)).toEqual([
        'activity.created',
        'activity.updated',
        'activity.created',
        'activity.deleted',
      ]);
    });

    it('lets only the author change it', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const call = await log(a, { type: 'OWNER', id: ids.ownerOfA });
      await context.prisma.owner.update({
        where: { id: ids.ownerOfA },
        data: { assignedAgentId: agentB.profileId },
      });
      // B now owns the record and sees the activity, but did not log it.
      await b.patch(`/api/activities/${call.id}`, { subject: 'x' }).expect(403);
      await b.delete(`/api/activities/${call.id}`).expect(403);
    });

    it('lets an admin delete at any time, with a reason', async () => {
      const a = await signIn(A_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const call = await log(a, { type: 'CLIENT', id: ids.clientOfA });
      await age(call.id, 72);
      const missing = await admin.delete(`/api/activities/${call.id}`);
      expect(missing.status).toBe(400);
      expect((missing.body as { code: string }).code).toBe(
        'ACTIVITY_REASON_REQUIRED',
      );
      await admin
        .patch(`/api/activities/${call.id}`, { subject: 'x' })
        .expect(403);
      await admin
        .delete(`/api/activities/${call.id}`, {
          reason: 'Logged on the wrong client',
        })
        .expect(204);
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'activity.deleted', entityId: call.id },
      });
      expect(audit.changes).toMatchObject({
        before: { type: 'CALL', recordType: 'CLIENT' },
        after: { reason: 'Logged on the wrong client' },
      });
    });
  });
});
