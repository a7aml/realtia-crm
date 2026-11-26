import {
  ListingType,
  OwnerType,
  PropertyType,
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
const AGENT_A_EMAIL = 'agent.a@example.com';
const AGENT_B_EMAIL = 'agent.b@example.com';
const CLIENT_EMAIL = 'client@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';

const NEW_OWNER = {
  type: OwnerType.LANDLORD,
  firstName: 'Wei Ming',
  lastName: 'Tan',
  email: 'WeiMing.Tan@Example.com',
  phone: '9123 4567',
};

interface OwnerBody {
  id: string;
  email: string | null;
  phone: string | null;
  agent: { id: string } | null;
}

type Method = 'get' | 'post' | 'patch' | 'delete';
const ENDPOINTS = (id: string): [Method, string, object?][] => [
  ['get', '/api/owners'],
  ['get', `/api/owners/${id}`],
  ['post', '/api/owners', NEW_OWNER],
  ['patch', `/api/owners/${id}`, { firstName: 'Changed' }],
  ['delete', `/api/owners/${id}`],
];

const label = ([method, path]: [Method, string, object?]) =>
  `${method} ${path}`;

describe('Owners (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;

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
    await createTestUser(context.prisma, { email: CLIENT_EMAIL });
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  async function createOwner(
    agent: TestBrowser,
    body: object = NEW_OWNER,
  ): Promise<OwnerBody> {
    const response = await agent.post('/api/owners', body);
    expect(response.status).toBe(201);
    return response.body as OwnerBody;
  }

  function call(
    browser: TestBrowser,
    [method, path, body]: [Method, string, object?],
  ) {
    return method === 'get' || method === 'delete'
      ? browser[method](path)
      : browser[method](path, body);
  }

  describe('access', () => {
    it('answers 401 on every endpoint without a session', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      for (const endpoint of ENDPOINTS(UNKNOWN_ID)) {
        const response = await call(anonymous, endpoint);
        expect(response.status, label(endpoint)).toBe(401);
      }
    });

    it('answers 403 on every endpoint for a client account', async () => {
      const client = await signIn(CLIENT_EMAIL);
      for (const endpoint of ENDPOINTS(UNKNOWN_ID)) {
        const response = await call(client, endpoint);
        expect(response.status, label(endpoint)).toBe(403);
      }
    });

    it('lets an admin read every owner but never write', async () => {
      const owner = await createOwner(await signIn(AGENT_A_EMAIL));
      const admin = await signIn(ADMIN_EMAIL);

      const list = await admin.get('/api/owners');
      expect(list.status).toBe(200);
      expect(list.body.total).toBe(1);
      expect((await admin.get(`/api/owners/${owner.id}`)).status).toBe(200);

      for (const endpoint of ENDPOINTS(owner.id).slice(2)) {
        const response = await call(admin, endpoint);
        expect(response.status, label(endpoint)).toBe(403);
        expect(response.body.code).toBe('AUTH_FORBIDDEN');
      }
      expect(await context.prisma.owner.count()).toBe(1);
    });

    it("hides another agent's owner (404) on read, edit and delete", async () => {
      const owner = await createOwner(await signIn(AGENT_A_EMAIL));
      const other = await signIn(AGENT_B_EMAIL);

      for (const endpoint of ENDPOINTS(owner.id).slice(1)) {
        if (endpoint[0] === 'post') continue;
        const response = await call(other, endpoint);
        expect(response.status, label(endpoint)).toBe(404);
        expect(response.body.code).toBe('OWNER_NOT_FOUND');
      }
      const list = await other.get('/api/owners');
      expect(list.body.total).toBe(0);
    });

    it('lets the owning agent read, edit and delete', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const owner = await createOwner(agent);
      expect(owner.agent?.id).toBe(agentA.profileId);

      expect((await agent.get(`/api/owners/${owner.id}`)).status).toBe(200);
      const edited = await agent.patch(`/api/owners/${owner.id}`, {
        firstName: 'Wei',
      });
      expect(edited.status).toBe(200);
      expect(edited.body.firstName).toBe('Wei');
      expect((await agent.delete(`/api/owners/${owner.id}`)).status).toBe(204);
      expect((await agent.get(`/api/owners/${owner.id}`)).status).toBe(404);
    });
  });

  describe('create', () => {
    it('stores the email lower-case and the phone in E.164', async () => {
      const owner = await createOwner(await signIn(AGENT_A_EMAIL));
      expect(owner.email).toBe('weiming.tan@example.com');
      expect(owner.phone).toBe('+6591234567');
    });

    it('requires an email or a phone', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const response = await agent.post('/api/owners', {
        ...NEW_OWNER,
        email: '',
        phone: null,
      });
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('OWNER_CONTACT_REQUIRED');
    });

    it('refuses an invalid phone and unknown fields', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const badPhone = await agent.post('/api/owners', {
        ...NEW_OWNER,
        phone: '12',
      });
      expect(badPhone.status).toBe(400);
      expect(badPhone.body.details[0].field).toBe('phone');

      const assigned = await agent.post('/api/owners', {
        ...NEW_OWNER,
        assignedAgentId: agentB.profileId,
      });
      expect(assigned.status).toBe(400);
    });
  });

  describe('duplicates', () => {
    it("blocks another agent's email or phone without revealing it", async () => {
      await createOwner(await signIn(AGENT_A_EMAIL));
      const other = await signIn(AGENT_B_EMAIL);

      const sameEmail = await other.post('/api/owners', {
        ...NEW_OWNER,
        email: 'weiming.tan@EXAMPLE.com',
        phone: null,
      });
      const samePhone = await other.post('/api/owners', {
        ...NEW_OWNER,
        email: null,
        phone: '+65 9123-4567',
      });

      for (const response of [sameEmail, samePhone]) {
        expect(response.status).toBe(409);
        expect(response.body.code).toBe('OWNER_DUPLICATE');
        const text = JSON.stringify(response.body);
        expect(text).not.toContain(agentA.profileId);
        expect(text).not.toContain('Wei Ming');
      }
    });

    it('lets exactly one of two simultaneous creates through', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const responses = await Promise.all([
        agent.post('/api/owners', NEW_OWNER),
        agent.post('/api/owners', NEW_OWNER),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      expect(await context.prisma.owner.count()).toBe(1);
    });

    it('frees the email and phone of a deleted owner', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const owner = await createOwner(agent);
      await agent.delete(`/api/owners/${owner.id}`).expect(204);
      await createOwner(agent);
    });
  });

  describe('list', () => {
    it('searches name, email and phone (in any format)', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      await createOwner(agent);
      await createOwner(agent, {
        type: OwnerType.SELLER,
        firstName: 'Aisha',
        lastName: 'Rahman',
        email: 'aisha@example.com',
      });

      for (const search of ['wei ming', 'aisha@', '9123 45', '+65 9123']) {
        const response = await agent.get('/api/owners').query({ search });
        expect(response.body.total, search).toBe(1);
      }
      const bySeller = await agent
        .get('/api/owners')
        .query({ type: OwnerType.SELLER });
      expect(bySeller.body.items[0].firstName).toBe('Aisha');
    });

    it('filters by agent for admins and ignores it for agents', async () => {
      await createOwner(await signIn(AGENT_A_EMAIL));
      const agentBBrowser = await signIn(AGENT_B_EMAIL);
      await createOwner(agentBBrowser, {
        ...NEW_OWNER,
        email: 'other@example.com',
        phone: null,
      });
      const admin = await signIn(ADMIN_EMAIL);

      const all = await admin.get('/api/owners');
      const ofA = await admin
        .get('/api/owners')
        .query({ agentId: agentA.profileId });
      const sneaky = await agentBBrowser
        .get('/api/owners')
        .query({ agentId: agentA.profileId });

      expect(all.body.total).toBe(2);
      expect(ofA.body.total).toBe(1);
      expect(ofA.body.items[0].agent.id).toBe(agentA.profileId);
      const sneakyItems = (sneaky.body as { items: OwnerBody[] }).items;
      expect(sneakyItems.map((item) => item.agent?.id)).toEqual([
        agentB.profileId,
      ]);
    });
  });

  describe('delete', () => {
    async function addProperty(ownerId: string, deleted: boolean) {
      await context.prisma.property.create({
        data: {
          ownerId,
          agentId: agentA.profileId,
          title: 'Orchard condo',
          listingType: ListingType.SALE,
          propertyType: PropertyType.CONDO,
          price: '1500000',
          currency: 'SGD',
          addressLine: '1 Orchard Road',
          city: 'Singapore',
          country: 'SG',
          deletedAt: deleted ? new Date() : null,
        },
      });
    }

    it('is refused while the owner has a live property', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const owner = await createOwner(agent);
      await addProperty(owner.id, false);

      const response = await agent.delete(`/api/owners/${owner.id}`);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('OWNER_HAS_PROPERTIES');
    });

    it('ignores soft-deleted properties', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const owner = await createOwner(agent);
      await addProperty(owner.id, true);

      await agent.delete(`/api/owners/${owner.id}`).expect(204);
      const row = await context.prisma.owner.findUnique({
        where: { id: owner.id },
      });
      expect(row?.deletedAt).not.toBeNull();
    });
  });

  it('writes an audit row for every change, with the request id', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const owner = await createOwner(agent);
    await agent.patch(`/api/owners/${owner.id}`, { lastName: 'Lim' });
    await agent.delete(`/api/owners/${owner.id}`);

    const logs = await context.prisma.auditLog.findMany({
      where: { entityType: 'Owner', entityId: owner.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(logs.map((log) => log.action)).toEqual([
      'owner.created',
      'owner.updated',
      'owner.deleted',
    ]);
    expect(logs.every((log) => log.actorId === agentA.userId)).toBe(true);
    expect(logs.every((log) => log.requestId)).toBe(true);
  });
});
