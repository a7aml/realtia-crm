import {
  ClientStatus,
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
const AGENT_A_EMAIL = 'agent.a@example.com';
const AGENT_B_EMAIL = 'agent.b@example.com';
const CLIENT_EMAIL = 'client.portal@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';
const HOUR_MS = 3_600_000;

/** A whole hour, days ahead, so tests never collide with "now". */
const at = (daysAhead: number, hour: number, minute = 0) => {
  const date = new Date(Date.now() + daysAhead * 24 * HOUR_MS);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
};

interface ViewingBody {
  id: string;
  status: string;
  isMine: boolean;
  client: { id: string } | null;
  notes: string | null;
  nextStatuses: string[];
  canReschedule: boolean;
}

type Method = 'get' | 'post' | 'patch' | 'put';
type Endpoint = [Method, string, object?];
const label = ([method, path]: Endpoint) => `${method} ${path}`;

describe('Viewings (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ids: {
    leadOfA: string;
    clientOfB: string;
    listingOfA: string;
    otherListingOfA: string;
    draftOfA: string;
    listingOfB: string;
  };

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function owner(agent: TestAgent, phone: string) {
    const row = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'O',
        lastName: phone.slice(-3),
        phone,
        assignedAgentId: agent.profileId,
      },
    });
    return row.id;
  }

  async function listing(
    agent: TestAgent,
    ownerId: string,
    status: PropertyStatus,
    title: string,
  ) {
    const row = await context.prisma.property.create({
      data: {
        ownerId,
        agentId: agent.profileId,
        title,
        listingType: 'SALE',
        propertyType: 'CONDO',
        status,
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

  async function client(agent: TestAgent, phone: string, status: ClientStatus) {
    const row = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'Client',
        lastName: phone.slice(-3),
        phone,
        intent: 'BUY',
        status,
        assignedAgentId: agent.profileId,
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
    await createTestUser(context.prisma, { email: CLIENT_EMAIL });
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
    const ownerA = await owner(agentA, '+6590000101');
    const ownerB = await owner(agentB, '+6590000102');
    ids = {
      leadOfA: await client(agentA, '+6590000201', ClientStatus.LEAD),
      clientOfB: await client(agentB, '+6590000202', ClientStatus.ACTIVE),
      listingOfA: await listing(agentA, ownerA, PropertyStatus.AVAILABLE, 'A1'),
      otherListingOfA: await listing(
        agentA,
        ownerA,
        PropertyStatus.RESERVED,
        'A2',
      ),
      draftOfA: await listing(agentA, ownerA, PropertyStatus.DRAFT, 'A3'),
      listingOfB: await listing(agentB, ownerB, PropertyStatus.AVAILABLE, 'B1'),
    };
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  function call(browser: TestBrowser, [method, path, body]: Endpoint) {
    return method === 'get' ? browser.get(path) : browser[method](path, body);
  }

  const book = (agent: TestBrowser, body: object) =>
    agent.post('/api/viewings', {
      clientId: ids.leadOfA,
      propertyId: ids.listingOfA,
      scheduledAt: at(2, 2),
      ...body,
    });

  async function booked(agent: TestBrowser, body: object = {}) {
    const response = await book(agent, body);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as ViewingBody;
  }

  const endpoints = (id: string): Endpoint[] => [
    ['get', '/api/viewings'],
    ['get', `/api/viewings/${id}`],
    [
      'post',
      '/api/viewings',
      { clientId: UNKNOWN_ID, propertyId: UNKNOWN_ID, scheduledAt: at(2, 2) },
    ],
    ['patch', `/api/viewings/${id}/reschedule`, { scheduledAt: at(3, 2) }],
    ['post', `/api/viewings/${id}/status`, { status: 'CONFIRMED' }],
    ['put', `/api/viewings/${id}/feedback`, { feedback: 'Good', rating: 4 }],
  ];

  describe('access', () => {
    it('answers 401 without a session and 403 for portal users', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      const portal = await signIn(CLIENT_EMAIL);
      for (const endpoint of endpoints(UNKNOWN_ID)) {
        expect((await call(anonymous, endpoint)).status, label(endpoint)).toBe(
          401,
        );
        expect((await call(portal, endpoint)).status, label(endpoint)).toBe(
          403,
        );
      }
    });

    it('lets an admin read every viewing in full but never write', async () => {
      const viewing = await booked(await signIn(AGENT_A_EMAIL));
      const admin = await signIn(ADMIN_EMAIL);
      const detail = await admin.get(`/api/viewings/${viewing.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.client.id).toBe(ids.leadOfA);
      expect(detail.body.nextStatuses).toEqual([]);
      for (const endpoint of endpoints(viewing.id).slice(2)) {
        expect((await call(admin, endpoint)).status, label(endpoint)).toBe(403);
      }
    });

    it("hides another agent's viewing unless it is on one's own listing", async () => {
      const viewing = await booked(await signIn(AGENT_A_EMAIL));
      const other = await signIn(AGENT_B_EMAIL);
      for (const endpoint of endpoints(viewing.id).slice(1)) {
        if (endpoint[1] === '/api/viewings') continue;
        expect((await call(other, endpoint)).status, label(endpoint)).toBe(404);
      }
    });

    it("shows the listing agent other agents' viewings without the client", async () => {
      const b = await signIn(AGENT_B_EMAIL);
      const viewing = (
        await b.post('/api/viewings', {
          clientId: ids.clientOfB,
          propertyId: ids.listingOfA,
          scheduledAt: at(2, 5),
          notes: 'Prefers mornings',
        })
      ).body as ViewingBody;
      expect(viewing.isMine).toBe(true);

      const a = await signIn(AGENT_A_EMAIL);
      const seen = (await a.get(`/api/viewings/${viewing.id}`))
        .body as ViewingBody;
      expect(seen).toMatchObject({ isMine: false, client: null, notes: null });
      expect(seen.nextStatuses).toEqual([]);
      const list = await a.get('/api/viewings');
      expect(list.body.total).toBe(1);
      expect(JSON.stringify(list.body)).not.toContain(ids.clientOfB);
      expect(
        (
          await a.post(`/api/viewings/${viewing.id}/status`, {
            status: 'CONFIRMED',
          })
        ).status,
      ).toBe(404);
    });
  });

  describe('booking', () => {
    it('books a viewing and makes the lead active, in one transaction', async () => {
      const viewing = await booked(await signIn(AGENT_A_EMAIL), {
        notes: 'Bring keys',
      });
      expect(viewing).toMatchObject({
        status: 'REQUESTED',
        isMine: true,
        notes: 'Bring keys',
      });
      const client = await context.prisma.client.findUniqueOrThrow({
        where: { id: ids.leadOfA },
      });
      expect(client.status).toBe('ACTIVE');
      const actions = await context.prisma.auditLog.findMany({
        // Sign-ins are recorded too (audit-log.md §2); only the changes here.
        where: { NOT: { action: { startsWith: 'auth.' } } },
        orderBy: { createdAt: 'asc' },
      });
      expect(actions.map((log) => log.action)).toEqual([
        'client.activated_by_viewing',
        'viewing.created',
      ]);
    });

    it("books on another agent's shared listing", async () => {
      const b = await signIn(AGENT_B_EMAIL);
      const response = await b.post('/api/viewings', {
        clientId: ids.clientOfB,
        propertyId: ids.listingOfA,
        scheduledAt: at(2, 3),
      });
      expect(response.status).toBe(201);
    });

    it('refuses bad clients, closed listings, past times and bad durations', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const code = async (body: object) =>
        (await book(a, body)).body.code as string;
      expect(await code({ clientId: ids.clientOfB })).toBe(
        'VIEWING_CLIENT_INVALID',
      );
      expect(await code({ propertyId: ids.draftOfA })).toBe(
        'VIEWING_PROPERTY_UNAVAILABLE',
      );
      expect(await code({ propertyId: UNKNOWN_ID })).toBe(
        'VIEWING_PROPERTY_UNAVAILABLE',
      );
      expect(
        await code({
          scheduledAt: new Date(Date.now() - HOUR_MS).toISOString(),
        }),
      ).toBe('VIEWING_IN_PAST');
      for (const bad of [
        { scheduledAt: '2026-12-01T10:00:00' },
        { durationMinutes: 10 },
        { durationMinutes: 181 },
        { agentId: agentB.profileId },
      ]) {
        expect((await book(a, bad)).status, JSON.stringify(bad)).toBe(400);
      }
      // Nothing half-done: the lead is still a lead.
      const lead = await context.prisma.client.findUniqueOrThrow({
        where: { id: ids.leadOfA },
      });
      expect(lead.status).toBe('LEAD');
    });
  });

  describe('overlaps', () => {
    it("blocks the agent's and the listing's overlapping slots, not touching ones", async () => {
      const a = await signIn(AGENT_A_EMAIL);
      await booked(a, { scheduledAt: at(2, 2), durationMinutes: 60 });

      const sameAgent = await book(a, {
        propertyId: ids.otherListingOfA,
        scheduledAt: at(2, 2, 30),
      });
      expect(sameAgent.body.code).toBe('VIEWING_TIME_CONFLICT');
      const touching = await book(a, {
        propertyId: ids.otherListingOfA,
        scheduledAt: at(2, 3),
      });
      expect(touching.status).toBe(201);
      const before = await book(a, {
        propertyId: ids.otherListingOfA,
        scheduledAt: at(2, 1, 15),
        durationMinutes: 45,
      });
      expect(before.status).toBe(201);

      const b = await signIn(AGENT_B_EMAIL);
      const sameListing = await b.post('/api/viewings', {
        clientId: ids.clientOfB,
        propertyId: ids.listingOfA,
        scheduledAt: at(2, 2, 45),
      });
      expect(sameListing.body.code).toBe('VIEWING_TIME_CONFLICT');
    });

    it('frees the slot of a cancelled viewing', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const first = await booked(a);
      await a
        .post(`/api/viewings/${first.id}/status`, {
          status: 'CANCELLED',
          cancelReason: 'Client ill',
        })
        .expect(200);
      expect((await book(a, {})).status).toBe(201);
    });

    it('lets one of two simultaneous bookings through', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const responses = await Promise.all([
        book(a, { propertyId: ids.listingOfA }),
        book(a, { propertyId: ids.otherListingOfA }),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
    });
  });

  describe('status, reschedule and feedback', () => {
    it('confirms, refuses early completion, cancels with a reason', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const viewing = await booked(a);
      const move = (body: object) =>
        a.post(`/api/viewings/${viewing.id}/status`, body);
      expect((await move({ status: 'CONFIRMED' })).body.nextStatuses).toEqual([
        'CANCELLED',
      ]);
      expect((await move({ status: 'COMPLETED' })).body.code).toBe(
        'VIEWING_NOT_STARTED',
      );
      expect((await move({ status: 'CANCELLED' })).body.code).toBe(
        'VIEWING_CANCEL_REASON_REQUIRED',
      );
      const cancelled = await move({
        status: 'CANCELLED',
        cancelReason: 'Owner away',
      });
      expect(cancelled.body).toMatchObject({
        status: 'CANCELLED',
        canReschedule: false,
      });
      expect((await move({ status: 'CONFIRMED' })).body.code).toBe(
        'VIEWING_INVALID_STATUS_TRANSITION',
      );
    });

    it('completes after the start, then takes feedback', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const viewing = await booked(a);
      await a
        .post(`/api/viewings/${viewing.id}/status`, { status: 'CONFIRMED' })
        .expect(200);
      expect(
        (
          await a.put(`/api/viewings/${viewing.id}/feedback`, {
            feedback: 'x',
            rating: 3,
          })
        ).body.code,
      ).toBe('VIEWING_FEEDBACK_NOT_ALLOWED');
      await context.prisma.viewing.update({
        where: { id: viewing.id },
        data: { scheduledAt: new Date(Date.now() - HOUR_MS) },
      });

      expect(
        (
          await a.post(`/api/viewings/${viewing.id}/status`, {
            status: 'COMPLETED',
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await a.put(`/api/viewings/${viewing.id}/feedback`, {
            feedback: 'Loved the view',
            rating: 6,
          })
        ).status,
      ).toBe(400);
      const saved = await a.put(`/api/viewings/${viewing.id}/feedback`, {
        feedback: 'Loved the view',
        rating: 5,
      });
      expect(saved.body).toMatchObject({
        feedback: 'Loved the view',
        rating: 5,
      });
    });

    it('reschedules without clashing with its own old slot', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const viewing = await booked(a, { durationMinutes: 60 });
      await booked(a, {
        propertyId: ids.otherListingOfA,
        scheduledAt: at(2, 4),
      });
      const reschedule = (scheduledAt: string, durationMinutes?: number) =>
        a.patch(`/api/viewings/${viewing.id}/reschedule`, {
          scheduledAt,
          durationMinutes,
        });

      const shifted = await reschedule(at(2, 2, 30));
      expect(shifted.status).toBe(200);
      expect(shifted.body.durationMinutes).toBe(60);
      expect((await reschedule(at(2, 3, 30))).body.code).toBe(
        'VIEWING_TIME_CONFLICT',
      );
      expect(
        (await reschedule(new Date(Date.now() - HOUR_MS).toISOString())).body
          .code,
      ).toBe('VIEWING_IN_PAST');
    });
  });

  describe('list', () => {
    it('filters by date range, client, listing and (admins) agent', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      await booked(a, { scheduledAt: at(2, 2) });
      await booked(a, {
        propertyId: ids.otherListingOfA,
        scheduledAt: at(5, 2),
      });
      const b = await signIn(AGENT_B_EMAIL);
      await b
        .post('/api/viewings', {
          clientId: ids.clientOfB,
          propertyId: ids.listingOfB,
          scheduledAt: at(2, 6),
        })
        .expect(201);
      const total = async (browser: TestBrowser, query: object) =>
        (await browser.get('/api/viewings').query(query)).body.total as number;

      expect(await total(a, {})).toBe(2);
      expect(await total(a, { from: at(1, 0), to: at(3, 0) })).toBe(1);
      expect(await total(a, { propertyId: ids.otherListingOfA })).toBe(1);
      expect(await total(a, { clientId: ids.leadOfA })).toBe(2);
      const admin = await signIn(ADMIN_EMAIL);
      expect(await total(admin, {})).toBe(3);
      expect(await total(admin, { agentId: agentB.userId })).toBe(1);
    });
  });
});
