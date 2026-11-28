import { OwnerType, UserRole } from '../src/generated/prisma/client.js';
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
const AGENT_A_EMAIL = 'agent.a@example.com';
const AGENT_B_EMAIL = 'agent.b@example.com';
const OWNER_EMAIL = 'owner.portal@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';

// Every client needs a lead source (lead-sources.md §3): "Website" is
// created with this id before each test.
const WEBSITE_ID = '0190a0b0-0000-7000-8000-0000000000a1';
const NEW_CLIENT = {
  firstName: 'Mei Ling',
  lastName: 'Wong',
  email: 'MeiLing.Wong@Example.com',
  phone: '9123 4567',
  intent: 'BUY',
  leadSourceId: WEBSITE_ID,
};

interface ClientBody {
  id: string;
  status: string;
  lostReason: string | null;
  email: string | null;
  phone: string | null;
  agent: { id: string } | null;
  preferences: Record<string, unknown> | null;
  nextStatuses: string[];
}

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
type Endpoint = [Method, string, object?];
const label = ([method, path]: Endpoint) => `${method} ${path}`;

const endpoints = (id: string): Endpoint[] => [
  ['get', '/api/clients'],
  ['get', `/api/clients/${id}`],
  ['post', '/api/clients', NEW_CLIENT],
  ['patch', `/api/clients/${id}`, { firstName: 'Changed' }],
  ['post', `/api/clients/${id}/status`, { status: 'ACTIVE' }],
  ['put', `/api/clients/${id}/preferences`, { areas: ['Orchard'] }],
  ['delete', `/api/clients/${id}`],
];
const READS = 2;

describe('Clients (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let websiteId: string;
  let retiredId: string;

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
    await createTestUser(context.prisma, {
      email: OWNER_EMAIL,
      role: UserRole.OWNER,
    });
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
    websiteId = (
      await context.prisma.leadSource.create({
        data: { id: WEBSITE_ID, name: 'Website' },
      })
    ).id;
    retiredId = (
      await context.prisma.leadSource.create({
        data: { name: 'Old flyer', isActive: false },
      })
    ).id;
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  function call(browser: TestBrowser, [method, path, body]: Endpoint) {
    return method === 'get' || method === 'delete'
      ? browser[method](path)
      : method === 'put'
        ? browser.put(path, body)
        : browser[method](path, body);
  }

  async function createClient(
    agent: TestBrowser,
    body: object = NEW_CLIENT,
  ): Promise<ClientBody> {
    const response = await agent.post('/api/clients', body);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as ClientBody;
  }

  describe('access', () => {
    it('answers 401 without a session and 403 for other roles', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      const owner = await signIn(OWNER_EMAIL);
      for (const endpoint of endpoints(UNKNOWN_ID)) {
        expect((await call(anonymous, endpoint)).status, label(endpoint)).toBe(
          401,
        );
        expect((await call(owner, endpoint)).status, label(endpoint)).toBe(403);
      }
    });

    it('lets an admin read every client but never write', async () => {
      const client = await createClient(await signIn(AGENT_A_EMAIL));
      const admin = await signIn(ADMIN_EMAIL);

      expect((await admin.get('/api/clients')).body.total).toBe(1);
      const detail = await admin.get(`/api/clients/${client.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.nextStatuses).toEqual([]);
      for (const endpoint of endpoints(client.id).slice(READS)) {
        const response = await call(admin, endpoint);
        expect(response.status, label(endpoint)).toBe(403);
      }
    });

    it("hides another agent's client everywhere", async () => {
      const client = await createClient(await signIn(AGENT_A_EMAIL));
      const other = await signIn(AGENT_B_EMAIL);
      for (const endpoint of endpoints(client.id).slice(1)) {
        if (endpoint[0] === 'post' && endpoint[1] === '/api/clients') continue;
        const response = await call(other, endpoint);
        expect(response.status, label(endpoint)).toBe(404);
        expect(response.body.code).toBe('CLIENT_NOT_FOUND');
      }
      expect((await other.get('/api/clients')).body.total).toBe(0);
    });
  });

  describe('create and edit', () => {
    it('creates a lead of the agent, with normalized contacts', async () => {
      const client = await createClient(await signIn(AGENT_A_EMAIL));
      expect(client.status).toBe('LEAD');
      expect(client.agent?.id).toBe(agentA.userId);
      expect(client.email).toBe('meiling.wong@example.com');
      expect(client.phone).toBe('+6591234567');
      expect(client.nextStatuses).toEqual(['ACTIVE', 'LOST']);
    });

    it('requires a contact and refuses server-set fields', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const none = await agent.post('/api/clients', {
        ...NEW_CLIENT,
        email: null,
        phone: '',
      });
      expect(none.body.code).toBe('CLIENT_CONTACT_REQUIRED');
      for (const extra of [
        { status: 'ACTIVE' },
        { assignedAgentId: agentB.profileId },
      ]) {
        const response = await agent.post('/api/clients', {
          ...NEW_CLIENT,
          ...extra,
        });
        expect(response.status).toBe(400);
      }
    });

    it('offers active lead sources only, but keeps an old one on edit', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const retired = await agent.post('/api/clients', {
        ...NEW_CLIENT,
        leadSourceId: retiredId,
      });
      expect(retired.body.code).toBe('CLIENT_LEAD_SOURCE_INVALID');

      const client = await createClient(agent, {
        ...NEW_CLIENT,
        leadSourceId: websiteId,
      });
      await context.prisma.client.update({
        where: { id: client.id },
        data: { leadSourceId: retiredId },
      });
      const edited = await agent.patch(`/api/clients/${client.id}`, {
        lastName: 'Tan',
      });
      expect(edited.status).toBe(200);
      expect(edited.body.leadSource.id).toBe(retiredId);

      const sources = await agent.get('/api/lead-sources');
      const items = (sources.body as { items: { name: string }[] }).items;
      expect(items.map((item) => item.name)).toEqual(['Old flyer', 'Website']);
    });
  });

  describe('duplicates', () => {
    it("blocks another agent's email or phone without revealing it", async () => {
      await createClient(await signIn(AGENT_A_EMAIL));
      const other = await signIn(AGENT_B_EMAIL);
      for (const contact of [
        { email: 'meiling.wong@EXAMPLE.com', phone: null },
        { email: null, phone: '+65 9123-4567' },
      ]) {
        const response = await other.post('/api/clients', {
          ...NEW_CLIENT,
          ...contact,
        });
        expect(response.status).toBe(409);
        expect(response.body.code).toBe('CLIENT_DUPLICATE');
        expect(JSON.stringify(response.body)).not.toContain('Mei Ling');
      }
    });

    it('lets exactly one of two simultaneous creates through', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const responses = await Promise.all([
        agent.post('/api/clients', NEW_CLIENT),
        agent.post('/api/clients', NEW_CLIENT),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
    });
  });

  describe('status', () => {
    it('follows the state machine and needs a reason to lose a client', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const client = await createClient(agent);
      const move = (body: object) =>
        agent.post(`/api/clients/${client.id}/status`, body);

      expect((await move({ status: 'CLOSED' })).body.code).toBe(
        'CLIENT_INVALID_STATUS_TRANSITION',
      );
      expect((await move({ status: 'LOST' })).body.code).toBe(
        'CLIENT_LOST_REASON_REQUIRED',
      );
      const lost = await move({
        status: 'LOST',
        lostReason: 'Bought elsewhere',
      });
      expect(lost.body.lostReason).toBe('Bought elsewhere');
      const reopened = await move({ status: 'LEAD' });
      expect(reopened.body.status).toBe('LEAD');
      expect(reopened.body.lostReason).toBeNull();
      expect((await move({ status: 'ACTIVE' })).status).toBe(200);
      const closed = await move({ status: 'CLOSED' });
      expect(closed.body.nextStatuses).toEqual([]);
      expect((await move({ status: 'LOST', lostReason: 'x' })).status).toBe(
        409,
      );
    });
  });

  describe('preferences', () => {
    it('saves, replaces and checks ranges', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const client = await createClient(agent);
      const save = (body: object) =>
        agent.put(`/api/clients/${client.id}/preferences`, body);

      const first = await save({
        listingType: 'SALE',
        minBudget: 800000,
        maxBudget: '1500000',
        propertyTypes: ['CONDO', 'CONDO', 'APARTMENT'],
        areas: [' Orchard ', 'Novena', 'Orchard'],
        minBedrooms: 2,
        moveInDate: '2027-03-01',
      });
      expect(first.status).toBe(200);
      expect(first.body.preferences).toMatchObject({
        minBudget: '800000.00',
        maxBudget: '1500000.00',
        currency: 'SGD',
        propertyTypes: ['CONDO', 'APARTMENT'],
        areas: ['Orchard', 'Novena'],
        moveInDate: '2027-03-01',
      });

      const replaced = await save({ areas: ['Bishan'] });
      expect(replaced.body.preferences).toMatchObject({
        listingType: null,
        minBudget: null,
        areas: ['Bishan'],
      });
      expect(await context.prisma.clientPreference.count()).toBe(1);

      const upsideDown = await save({ minBedrooms: 4, maxBedrooms: 2 });
      expect(upsideDown.status).toBe(400);
      expect(upsideDown.body.code).toBe('CLIENT_PREFERENCES_INVALID');
      expect(upsideDown.body.details[0].field).toBe('maxBedrooms');
      expect((await save({ moveInDate: '2027-02-30' })).status).toBe(400);
    });
  });

  describe('delete', () => {
    it('refuses clients with viewings or deals', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const client = await createClient(agent);
      const owner = await context.prisma.owner.create({
        data: {
          type: OwnerType.SELLER,
          firstName: 'O',
          lastName: 'W',
          phone: '+6590000999',
          assignedAgentId: agentA.profileId,
        },
      });
      const property = await context.prisma.property.create({
        data: {
          ownerId: owner.id,
          agentId: agentA.profileId,
          title: 'P',
          listingType: 'SALE',
          propertyType: 'CONDO',
          price: '1000000',
          currency: 'SGD',
          addressLine: '1 Road',
          city: 'Singapore',
          country: 'SG',
        },
      });
      await context.prisma.deal.create({
        data: {
          clientId: client.id,
          propertyId: property.id,
          agentId: agentA.profileId,
          dealType: 'SALE',
          currency: 'SGD',
        },
      });
      expect((await agent.delete(`/api/clients/${client.id}`)).body.code).toBe(
        'CLIENT_HAS_HISTORY',
      );
      await context.prisma.deal.deleteMany();
      expect((await agent.delete(`/api/clients/${client.id}`)).status).toBe(
        204,
      );
      // The email and phone are free again.
      await createClient(agent);
    });
  });

  describe('list', () => {
    it('searches and filters; admins filter by agent', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const referralId = (
        await context.prisma.leadSource.create({ data: { name: 'Referral' } })
      ).id;
      await createClient(agent, { ...NEW_CLIENT, leadSourceId: websiteId });
      await createClient(agent, {
        firstName: 'Arjun',
        lastName: 'Nair',
        phone: '+65 8111 2222',
        intent: 'RENT',
        leadSourceId: referralId,
      });
      await createClient(await signIn(AGENT_B_EMAIL), {
        firstName: 'Other',
        lastName: 'Client',
        email: 'other@example.com',
        intent: 'BOTH',
        leadSourceId: referralId,
      });
      const count = async (browser: TestBrowser, query: object) =>
        (await browser.get('/api/clients').query(query)).body.total as number;

      expect(await count(agent, {})).toBe(2);
      expect(await count(agent, { search: 'arjun' })).toBe(1);
      expect(await count(agent, { search: '8111 22' })).toBe(1);
      expect(await count(agent, { intent: 'RENT' })).toBe(1);
      expect(await count(agent, { leadSourceId: websiteId })).toBe(1);
      expect(await count(agent, { status: 'ACTIVE' })).toBe(0);
      expect(await count(agent, { agentId: agentB.userId })).toBe(2);

      const admin = await signIn(ADMIN_EMAIL);
      expect(await count(admin, {})).toBe(3);
      expect(await count(admin, { agentId: agentB.userId })).toBe(1);
    });
  });

  it('writes an audit row for every change', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const client = await createClient(agent);
    await agent.patch(`/api/clients/${client.id}`, { notes: 'Prefers calls' });
    await agent.post(`/api/clients/${client.id}/status`, { status: 'ACTIVE' });
    await agent.put(`/api/clients/${client.id}/preferences`, {
      areas: ['Orchard'],
    });
    await agent.delete(`/api/clients/${client.id}`);

    const logs = await context.prisma.auditLog.findMany({
      where: { entityType: 'Client', entityId: client.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(logs.map((log) => log.action)).toEqual([
      'client.created',
      'client.updated',
      'client.status_changed',
      'client.preferences_saved',
      'client.deleted',
    ]);
  });
});
