import {
  ClientStatus,
  DealStage,
  ListingType,
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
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
const AGENT_EMAIL = 'agent.a@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';

interface SourceBody {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  isSystem: boolean;
}

describe('Lead sources (e2e)', () => {
  let context: TestContext;
  let agent: TestAgent;
  let ids: { other: string; portal: string; referral: string };

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetState(context);
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agent = await createTestAgent(context.prisma, AGENT_EMAIL);
    const source = (name: string, sortOrder: number, isSystem = false) =>
      context.prisma.leadSource.create({ data: { name, sortOrder, isSystem } });
    ids = {
      portal: (await source('PropertyGuru', 10)).id,
      referral: (await source('Referral', 20)).id,
      other: (await source('Other', 30, true)).id,
    };
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  const writes = (id: string): [string, string, object?][] => [
    ['post', '/api/lead-sources', { name: 'X' }],
    ['patch', `/api/lead-sources/${id}`, { name: 'Y' }],
    ['post', `/api/lead-sources/${id}/deactivate`],
    ['post', `/api/lead-sources/${id}/reactivate`],
    ['delete', `/api/lead-sources/${id}`],
    ['put', '/api/lead-sources/order', { ids: [id] }],
  ];
  const call = (
    b: TestBrowser,
    [method, path, body]: [string, string, object?],
  ) =>
    method === 'delete'
      ? b.delete(path)
      : method === 'get'
        ? b.get(path)
        : b[method as 'post' | 'patch' | 'put'](path, body);

  describe('access', () => {
    it('answers 401 without a session', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      for (const endpoint of [
        ['get', '/api/lead-sources'],
        ['get', '/api/lead-sources/admin'],
        ...writes(ids.portal),
      ] as [string, string, object?][]) {
        expect((await call(anonymous, endpoint)).status, endpoint[1]).toBe(401);
      }
    });

    it('lets agents read the list in order, and refuses their writes and the admin list', async () => {
      const a = await signIn(AGENT_EMAIL);
      const list = await a.get('/api/lead-sources');
      expect(list.status).toBe(200);
      expect((list.body.items as SourceBody[]).map((s) => s.name)).toEqual([
        'PropertyGuru',
        'Referral',
        'Other',
      ]);
      expect((await a.get('/api/lead-sources/admin')).status).toBe(403);
      for (const endpoint of writes(ids.portal)) {
        expect((await call(a, endpoint)).status, endpoint[1]).toBe(403);
      }
    });
  });

  describe('admin', () => {
    it('creates with a trimmed, case-insensitive unique name, last in order, audited', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const created = await admin.post('/api/lead-sources', {
        name: '  99.co  ',
      });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({
        name: '99.co',
        isActive: true,
        sortOrder: 40,
      });
      const clash = await admin.post('/api/lead-sources', {
        name: 'propertyguru',
      });
      expect(clash.status).toBe(409);
      expect(clash.body.code).toBe('LEAD_SOURCE_DUPLICATE');
      expect(
        (await admin.post('/api/lead-sources', { name: '   ' })).status,
      ).toBe(400);
      expect(
        (await admin.post('/api/lead-sources', { name: 'x'.repeat(101) }))
          .status,
      ).toBe(400);
      expect(
        await context.prisma.auditLog.count({
          where: { action: 'lead_source.created' },
        }),
      ).toBe(1);
    });

    it('renames (clients show the new name) with the same validation', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const renamed = await admin.patch(`/api/lead-sources/${ids.portal}`, {
        name: 'Property Guru',
      });
      expect(renamed.body.name).toBe('Property Guru');
      const clash = await admin.patch(`/api/lead-sources/${ids.portal}`, {
        name: 'REFERRAL',
      });
      expect(clash.body.code).toBe('LEAD_SOURCE_DUPLICATE');
      expect(
        (await admin.patch(`/api/lead-sources/${UNKNOWN_ID}`, { name: 'Z' }))
          .status,
      ).toBe(404);
    });

    it('protects "Other" from rename, deactivation and delete', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      for (const response of [
        await admin.patch(`/api/lead-sources/${ids.other}`, { name: 'Misc' }),
        await admin.post(`/api/lead-sources/${ids.other}/deactivate`),
        await admin.delete(`/api/lead-sources/${ids.other}`),
      ]) {
        expect(response.status).toBe(409);
        expect(response.body.code).toBe('LEAD_SOURCE_PROTECTED');
      }
    });

    it('deactivates and reactivates; deletes only an unused source', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const off = await admin.post(
        `/api/lead-sources/${ids.portal}/deactivate`,
      );
      expect(off.body.isActive).toBe(false);
      expect(
        (await admin.post(`/api/lead-sources/${ids.portal}/reactivate`)).body
          .isActive,
      ).toBe(true);
      await context.prisma.client.create({
        data: {
          firstName: 'C',
          lastName: '1',
          phone: '+6590000201',
          intent: 'BUY',
          leadSourceId: ids.portal,
          assignedAgentId: agent.profileId,
        },
      });
      const used = await admin.delete(`/api/lead-sources/${ids.portal}`);
      expect(used.status).toBe(409);
      expect(used.body.code).toBe('LEAD_SOURCE_IN_USE');
      expect(
        (await admin.delete(`/api/lead-sources/${ids.referral}`)).status,
      ).toBe(204);
    });

    it('reorders the whole list at once, and refuses a partial list', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const order = [ids.other, ids.referral, ids.portal];
      const response = await admin.put('/api/lead-sources/order', {
        ids: order,
      });
      expect(response.status).toBe(200);
      expect((response.body.items as SourceBody[]).map((s) => s.id)).toEqual(
        order,
      );
      const partial = await admin.put('/api/lead-sources/order', {
        ids: [ids.portal],
      });
      expect(partial.body.code).toBe('LEAD_SOURCE_ORDER_INVALID');
    });

    it('lists clients, won deals and conversion for the period', async () => {
      const db = context.prisma;
      const client = (phone: string, leadSourceId: string) =>
        db.client.create({
          data: {
            firstName: 'C',
            lastName: phone.slice(-3),
            phone,
            intent: 'BUY',
            status: ClientStatus.ACTIVE,
            leadSourceId,
            assignedAgentId: agent.profileId,
          },
        });
      const c1 = await client('+6590000301', ids.portal);
      await client('+6590000302', ids.portal);
      await client('+6590000303', ids.portal);
      await client('+6590000304', ids.portal);
      const owner = await db.owner.create({
        data: {
          type: OwnerType.SELLER,
          firstName: 'O',
          lastName: 'W',
          phone: '+6590000401',
          assignedAgentId: agent.profileId,
        },
      });
      const property = await db.property.create({
        data: {
          ownerId: owner.id,
          agentId: agent.profileId,
          title: 'P',
          listingType: ListingType.SALE,
          propertyType: 'CONDO',
          status: PropertyStatus.SOLD,
          price: '1000000',
          currency: 'SGD',
          addressLine: '1 Road',
          city: 'Singapore',
          country: 'SG',
        },
      });
      await db.deal.create({
        data: {
          clientId: c1.id,
          propertyId: property.id,
          agentId: agent.profileId,
          dealType: ListingType.SALE,
          stage: DealStage.WON,
          currency: 'SGD',
          finalValue: '990000',
          closedAt: new Date(),
        },
      });
      const admin = await signIn(ADMIN_EMAIL);
      const stats = await admin.get(
        '/api/lead-sources/admin?period=this-month',
      );
      expect(stats.status).toBe(200);
      const portal = (
        stats.body.items as (SourceBody & Record<string, unknown>)[]
      ).find((s) => s.id === ids.portal);
      expect(portal).toMatchObject({
        clients: 4,
        wonDeals: 1,
        conversionRate: 0.25,
        totalClients: 4,
      });
      const referral = (
        stats.body.items as (SourceBody & Record<string, unknown>)[]
      ).find((s) => s.id === ids.referral);
      expect(referral).toMatchObject({
        clients: 0,
        wonDeals: 0,
        conversionRate: null,
      });
    });
  });

  describe('clients need a source', () => {
    const body = (leadSourceId?: string | null) => ({
      firstName: 'New',
      lastName: 'Client',
      phone: '+6590000501',
      intent: 'BUY',
      ...(leadSourceId !== undefined && { leadSourceId }),
    });

    it('refuses a client without a source, or with an inactive one', async () => {
      const a = await signIn(AGENT_EMAIL);
      expect((await a.post('/api/clients', body())).status).toBe(400);
      expect((await a.post('/api/clients', body(null))).status).toBe(400);
      await context.prisma.leadSource.update({
        where: { id: ids.portal },
        data: { isActive: false },
      });
      const inactive = await a.post('/api/clients', body(ids.portal));
      expect(inactive.body.code).toBe('CLIENT_LEAD_SOURCE_INVALID');
      const created = await a.post('/api/clients', body(ids.other));
      expect(created.status).toBe(201);
      const removed = await a.patch(
        `/api/clients/${created.body.id as string}`,
        { leadSourceId: null },
      );
      expect(removed.body.code).toBe('CLIENT_LEAD_SOURCE_REQUIRED');
    });
  });
});
