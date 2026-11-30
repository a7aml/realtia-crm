import {
  ClientStatus,
  ContractStatus,
  ContractType,
  DealStage,
  OfferParty,
  OfferStatus,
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
const AGENT_C_EMAIL = 'agent.c@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';
const DAY_MS = 86_400_000;

interface DealBody {
  id: string;
  stage: DealStage;
  version: number;
  access: string;
  value: { amount: string; currency: string } | null;
  client: { id: string; email: string | null; phone: string | null };
  property: { id: string; status: PropertyStatus };
  lostReason: string | null;
  lostNote: string | null;
  lostAtStage: DealStage | null;
  moves: {
    forward: DealStage | null;
    forwardBlockedBy: string | null;
    back: DealStage | null;
    canLose: boolean;
    canReopen: boolean;
  };
  offers: { status: OfferStatus; note: string | null }[];
  contract: { status: ContractStatus } | null;
  viewings: { id: string }[];
  history: {
    fromStage: DealStage | null;
    toStage: DealStage;
    note: string | null;
  }[];
}

type Method = 'get' | 'post' | 'patch';
type Endpoint = [Method, string, object?];
const label = ([method, path]: Endpoint) => `${method} ${path}`;

describe('Deals (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ids: {
    clientOfA: string;
    lostClientOfA: string;
    secondClientOfA: string;
    clientOfB: string;
    saleOfA: string;
    rentOfA: string;
    draftOfA: string;
    saleOfB: string;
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
    listingType: 'SALE' | 'RENT' = 'SALE',
  ) {
    const row = await context.prisma.property.create({
      data: {
        ownerId,
        agentId: agent.profileId,
        title: `${listingType} ${status}`,
        listingType,
        propertyType: 'CONDO',
        status,
        price: listingType === 'SALE' ? '1000000' : '4500',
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
        email: `c${phone.slice(-3)}@example.com`,
        intent: 'BUY',
        status,
        lostReason: status === ClientStatus.LOST ? 'Moved away' : null,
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
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
    await createTestAgent(context.prisma, AGENT_C_EMAIL);
    const ownerA = await owner(agentA, '+6590000101');
    const ownerB = await owner(agentB, '+6590000102');
    ids = {
      clientOfA: await client(agentA, '+6590000201', ClientStatus.LEAD),
      lostClientOfA: await client(agentA, '+6590000202', ClientStatus.LOST),
      secondClientOfA: await client(agentA, '+6590000203', ClientStatus.ACTIVE),
      clientOfB: await client(agentB, '+6590000204', ClientStatus.ACTIVE),
      saleOfA: await listing(agentA, ownerA, PropertyStatus.AVAILABLE),
      rentOfA: await listing(agentA, ownerA, PropertyStatus.AVAILABLE, 'RENT'),
      draftOfA: await listing(agentA, ownerA, PropertyStatus.DRAFT),
      saleOfB: await listing(agentB, ownerB, PropertyStatus.AVAILABLE),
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

  async function created(agent: TestBrowser, body: object = {}) {
    const response = await agent.post('/api/deals', {
      clientId: ids.clientOfA,
      propertyId: ids.saleOfA,
      dealType: 'SALE',
      ...body,
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as DealBody;
  }

  /** Sets a deal's stage directly (offers and contracts come in later PRs). */
  async function atStage(id: string, stage: DealStage) {
    await context.prisma.deal.update({ where: { id }, data: { stage } });
    return (await context.prisma.deal.findUniqueOrThrow({ where: { id } }))
      .version;
  }

  async function offer(dealId: string, status: OfferStatus) {
    await context.prisma.offer.create({
      data: {
        dealId,
        madeBy: OfferParty.CLIENT,
        amount: '950000',
        currency: 'SGD',
        status,
      },
    });
  }

  const endpoints = (id: string): Endpoint[] => [
    ['get', '/api/deals'],
    ['get', '/api/deals/board'],
    ['get', `/api/deals/${id}`],
    [
      'post',
      '/api/deals',
      { clientId: UNKNOWN_ID, propertyId: UNKNOWN_ID, dealType: 'SALE' },
    ],
    ['patch', `/api/deals/${id}`, { expectedValue: '900000', version: 0 }],
    ['post', `/api/deals/${id}/stage`, { stage: 'VIEWING', version: 0 }],
    ['post', `/api/deals/${id}/lose`, { reason: 'PRICE', version: 0 }],
    ['post', `/api/deals/${id}/reopen`, { version: 0 }],
  ];
  const writes = (id: string) => endpoints(id).slice(3);

  describe('access', () => {
    it('answers 401 without a session', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      for (const endpoint of endpoints(UNKNOWN_ID)) {
        expect((await call(anonymous, endpoint)).status, label(endpoint)).toBe(
          401,
        );
      }
    });

    it('lets an admin read every deal but never write (403)', async () => {
      const deal = await created(await signIn(AGENT_A_EMAIL));
      const admin = await signIn(ADMIN_EMAIL);
      const detail = await admin.get(`/api/deals/${deal.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body).toMatchObject({ access: 'admin' });
      expect(detail.body.client.phone).toBe('+6590000201');
      expect((await admin.get('/api/deals')).body.total).toBe(1);
      for (const endpoint of writes(deal.id)) {
        expect((await call(admin, endpoint)).status, label(endpoint)).toBe(403);
      }
    });

    it('answers 404 to an agent with no link to the deal', async () => {
      const deal = await created(await signIn(AGENT_A_EMAIL));
      const other = await signIn(AGENT_C_EMAIL);
      for (const endpoint of endpoints(deal.id).slice(2)) {
        if (endpoint[1] === '/api/deals') continue;
        expect((await call(other, endpoint)).status, label(endpoint)).toBe(404);
      }
      expect((await other.get('/api/deals')).body.total).toBe(0);
    });

    it('lets the listing agent read without the client contact, never write', async () => {
      const b = await signIn(AGENT_B_EMAIL);
      const shared = await b.post('/api/deals', {
        clientId: ids.clientOfB,
        propertyId: ids.saleOfA,
        dealType: 'SALE',
      });
      expect(shared.status).toBe(201);
      const a = await signIn(AGENT_A_EMAIL);
      const seen = await a.get(`/api/deals/${shared.body.id}`);
      expect(seen.status).toBe(200);
      expect(seen.body).toMatchObject({
        access: 'listing-agent',
        client: { email: null, phone: null },
        moves: { forward: null, back: null, canLose: false },
      });
      expect((await a.get('/api/deals')).body.total).toBe(0);
      expect((await a.get('/api/deals?view=listings')).body.total).toBe(1);
      for (const endpoint of writes((shared.body as DealBody).id).slice(1)) {
        expect((await call(a, endpoint)).status, label(endpoint)).toBe(403);
      }
    });

    it('gives the deal agent full access', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      expect(deal).toMatchObject({ access: 'deal-agent', stage: 'NEW' });
      expect(deal.client.email).toBe('c201@example.com');
      expect((await a.get(`/api/deals/${deal.id}`)).status).toBe(200);
      const moved = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'VIEWING',
        version: deal.version,
      });
      expect(moved.status).toBe(200);
    });
  });

  describe('create', () => {
    it('defaults the value and currency to the listing and writes history + audit', async () => {
      const deal = await created(await signIn(AGENT_A_EMAIL));
      expect(deal.value).toEqual({ amount: '1000000.00', currency: 'SGD' });
      expect(deal.history).toMatchObject([{ fromStage: null, toStage: 'NEW' }]);
      expect(
        await context.prisma.auditLog.count({
          where: { action: 'deal.created', entityId: deal.id },
        }),
      ).toBe(1);
    });

    it('starts at VIEWING when the client already viewed the listing, and links the viewing', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const viewing = await a.post('/api/viewings', {
        clientId: ids.clientOfA,
        propertyId: ids.saleOfA,
        scheduledAt: new Date(Date.now() + 2 * DAY_MS).toISOString(),
      });
      expect(viewing.status).toBe(201);
      const deal = await created(a);
      expect(deal.stage).toBe('VIEWING');
      expect(deal.viewings.map((v) => v.id)).toEqual([viewing.body.id]);
      const linked = await context.prisma.viewing.findUniqueOrThrow({
        where: { id: viewing.body.id as string },
      });
      expect(linked.dealId).toBe(deal.id);
    });

    it.each([
      [
        'a sale deal on a rental',
        { propertyId: 'rentOfA' },
        400,
        'DEAL_TYPE_MISMATCH',
      ],
      [
        'a draft listing',
        { propertyId: 'draftOfA' },
        409,
        'DEAL_PROPERTY_UNAVAILABLE',
      ],
      [
        'a lost client',
        { clientId: 'lostClientOfA' },
        400,
        'DEAL_CLIENT_INVALID',
      ],
      [
        "another agent's client",
        { clientId: 'clientOfB' },
        400,
        'DEAL_CLIENT_INVALID',
      ],
    ] as const)('refuses %s', async (_label, override, status, code) => {
      const a = await signIn(AGENT_A_EMAIL);
      const body = Object.fromEntries(
        Object.entries(override).map(([key, name]) => [key, ids[name]]),
      );
      const response = await a.post('/api/deals', {
        clientId: ids.clientOfA,
        propertyId: ids.saleOfA,
        dealType: 'SALE',
        ...body,
      });
      expect(response.status).toBe(status);
      expect(response.body.code).toBe(code);
    });

    it('allows a deal on a shared listing of another agent', async () => {
      const deal = await created(await signIn(AGENT_A_EMAIL), {
        propertyId: ids.saleOfB,
      });
      expect(deal.access).toBe('deal-agent');
    });

    it('allows one open deal per client and listing, even under a race', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const body = {
        clientId: ids.clientOfA,
        propertyId: ids.saleOfA,
        dealType: 'SALE',
      };
      const results = await Promise.all([
        a.post('/api/deals', body),
        a.post('/api/deals', body),
        a.post('/api/deals', body),
      ]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses).toEqual([201, 409, 409]);
      expect(
        results
          .filter((r) => r.status === 409)
          .map((r) => (r.body as { code: string }).code),
      ).toEqual(['DEAL_ALREADY_EXISTS', 'DEAL_ALREADY_EXISTS']);
    });
  });

  describe('automatic move from a viewing', () => {
    it('moves a NEW deal to VIEWING when a viewing is booked, in the same transaction', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const viewing = await a.post('/api/viewings', {
        clientId: ids.clientOfA,
        propertyId: ids.saleOfA,
        scheduledAt: new Date(Date.now() + 3 * DAY_MS).toISOString(),
      });
      expect(viewing.status).toBe(201);
      const after = (await a.get(`/api/deals/${deal.id}`)).body as DealBody;
      expect(after.stage).toBe('VIEWING');
      expect(after.version).toBe(deal.version + 1);
      expect(after.history[0]).toMatchObject({
        fromStage: 'NEW',
        toStage: 'VIEWING',
      });
      expect(after.viewings).toHaveLength(1);
    });

    it('leaves a deal past NEW where it is', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      await atStage(deal.id, DealStage.OFFER);
      await a.post('/api/viewings', {
        clientId: ids.clientOfA,
        propertyId: ids.saleOfA,
        scheduledAt: new Date(Date.now() + 3 * DAY_MS).toISOString(),
      });
      expect((await a.get(`/api/deals/${deal.id}`)).body.stage).toBe('OFFER');
    });
  });

  describe('manual moves', () => {
    it('moves forward only when the requirement is met', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const version = await atStage(deal.id, DealStage.VIEWING);
      const blocked = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'OFFER',
        version,
      });
      expect(blocked.status).toBe(409);
      expect(blocked.body.code).toBe('DEAL_REQUIREMENT_NOT_MET');
      await offer(deal.id, OfferStatus.PENDING);
      const moved = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'OFFER',
        version,
      });
      expect(moved.status).toBe(200);
      expect(moved.body.stage).toBe('OFFER');
    });

    it('never wins by hand', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const version = await atStage(deal.id, DealStage.CONTRACT);
      await offer(deal.id, OfferStatus.ACCEPTED);
      const response = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'WON',
        version,
      });
      expect(response.body.code).toBe('DEAL_REQUIREMENT_NOT_MET');
    });

    it('goes back one step with a note, withdrawing the accepted offer and freeing the listing', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const version = await atStage(deal.id, DealStage.NEGOTIATION);
      await offer(deal.id, OfferStatus.ACCEPTED);
      await context.prisma.property.update({
        where: { id: ids.saleOfA },
        data: { status: PropertyStatus.UNDER_OFFER },
      });
      const noNote = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'OFFER',
        version,
      });
      expect(noNote.body.code).toBe('DEAL_NOTE_REQUIRED');
      const back = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'OFFER',
        note: 'Buyer reopened the price',
        version,
      });
      expect(back.status).toBe(200);
      const body = back.body as DealBody;
      expect(body.stage).toBe('OFFER');
      expect(body.offers[0]).toMatchObject({
        status: 'WITHDRAWN',
        note: 'Buyer reopened the price',
      });
      expect(body.property.status).toBe('AVAILABLE');
      expect(body.history[0]).toMatchObject({
        fromStage: 'NEGOTIATION',
        toStage: 'OFFER',
        note: 'Buyer reopened the price',
      });
    });

    it('keeps the listing under offer when another deal on it has an accepted offer', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const first = await created(a);
      const second = await created(a, { clientId: ids.secondClientOfA });
      const version = await atStage(first.id, DealStage.NEGOTIATION);
      await offer(first.id, OfferStatus.ACCEPTED);
      await offer(second.id, OfferStatus.ACCEPTED);
      await context.prisma.property.update({
        where: { id: ids.saleOfA },
        data: { status: PropertyStatus.UNDER_OFFER },
      });
      const back = await a.post(`/api/deals/${first.id}/stage`, {
        stage: 'OFFER',
        note: 'x',
        version,
      });
      expect(back.body.property.status).toBe('UNDER_OFFER');
    });

    it('goes back from CONTRACT only while the contract is a draft, deleting it', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const version = await atStage(deal.id, DealStage.CONTRACT);
      await offer(deal.id, OfferStatus.ACCEPTED);
      const contract = await context.prisma.contract.create({
        data: {
          dealId: deal.id,
          type: ContractType.SALE,
          status: ContractStatus.SENT,
          price: '950000',
          currency: 'SGD',
          startDate: new Date(),
        },
      });
      const sent = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'NEGOTIATION',
        note: 'x',
        version,
      });
      expect(sent.body.code).toBe('DEAL_CONTRACT_NOT_DRAFT');
      await context.prisma.contract.update({
        where: { id: contract.id },
        data: { status: ContractStatus.DRAFT },
      });
      const back = await a.post(`/api/deals/${deal.id}/stage`, {
        stage: 'NEGOTIATION',
        note: 'Terms changed',
        version,
      });
      expect(back.status).toBe(200);
      expect(back.body.contract).toBeNull();
    });

    it('refuses a stale version (409 DEAL_CONFLICT) and lets one of two racers win', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const results = await Promise.all([
        a.post(`/api/deals/${deal.id}/stage`, {
          stage: 'VIEWING',
          version: deal.version,
        }),
        a.patch(`/api/deals/${deal.id}`, {
          expectedValue: '990000',
          version: deal.version,
        }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(results.find((r) => r.status === 409)?.body.code).toBe(
        'DEAL_CONFLICT',
      );
    });
  });

  describe('lose and reopen', () => {
    it('loses with a reason, saves the stage, frees the listing, then reopens there', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const version = await atStage(deal.id, DealStage.NEGOTIATION);
      await context.prisma.property.update({
        where: { id: ids.saleOfA },
        data: { status: PropertyStatus.UNDER_OFFER },
      });
      const other = await a.post(`/api/deals/${deal.id}/lose`, {
        reason: 'OTHER',
        version,
      });
      expect(other.body.code).toBe('DEAL_NOTE_REQUIRED');
      const lost = await a.post(`/api/deals/${deal.id}/lose`, {
        reason: 'FINANCING',
        version,
      });
      expect(lost.status).toBe(200);
      expect(lost.body).toMatchObject({
        stage: 'LOST',
        lostReason: 'FINANCING',
        lostAtStage: 'NEGOTIATION',
        property: { status: 'AVAILABLE' },
        moves: { canReopen: true },
      });
      const reopened = await a.post(`/api/deals/${deal.id}/reopen`, {
        version: (lost.body as DealBody).version,
      });
      expect(reopened.status).toBe(200);
      expect(reopened.body).toMatchObject({
        stage: 'NEGOTIATION',
        lostReason: null,
        lostAtStage: null,
      });
    });

    it('does not reopen once the listing is gone', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const lost = await a.post(`/api/deals/${deal.id}/lose`, {
        reason: 'PRICE',
        version: deal.version,
      });
      await context.prisma.property.update({
        where: { id: ids.saleOfA },
        data: { status: PropertyStatus.SOLD },
      });
      const response = await a.post(`/api/deals/${deal.id}/reopen`, {
        version: (lost.body as DealBody).version,
      });
      expect(response.body.code).toBe('DEAL_NOT_REOPENABLE');
    });

    it('does not reopen when the client has opened another deal on the listing', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const lost = await a.post(`/api/deals/${deal.id}/lose`, {
        reason: 'PRICE',
        version: deal.version,
      });
      await created(a);
      const response = await a.post(`/api/deals/${deal.id}/reopen`, {
        version: (lost.body as DealBody).version,
      });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('DEAL_ALREADY_EXISTS');
    });

    it('refuses edits on a closed deal', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const deal = await created(a);
      const lost = await a.post(`/api/deals/${deal.id}/lose`, {
        reason: 'PRICE',
        version: deal.version,
      });
      const response = await a.patch(`/api/deals/${deal.id}`, {
        expectedValue: '1',
        version: (lost.body as DealBody).version,
      });
      expect(response.body.code).toBe('DEAL_CLOSED');
    });
  });

  describe('board and list', () => {
    it('counts and totals every column, and filters the list', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      await created(a);
      const rent = await created(a, {
        clientId: ids.secondClientOfA,
        propertyId: ids.rentOfA,
        dealType: 'RENT',
      });
      await atStage(rent.id, DealStage.OFFER);
      const board = await a.get('/api/deals/board');
      expect(board.status).toBe(200);
      const columns = board.body.columns as {
        stage: string;
        count: number;
        total: { amount: string };
        deals: unknown[];
      }[];
      expect(columns.map((c) => c.stage)).toEqual([
        'NEW',
        'VIEWING',
        'OFFER',
        'NEGOTIATION',
        'CONTRACT',
        'WON',
        'LOST',
      ]);
      expect(columns[0]).toMatchObject({
        count: 1,
        total: { amount: '1000000.00' },
      });
      expect(columns[2]).toMatchObject({
        count: 1,
        total: { amount: '4500.00' },
      });
      const rentals = await a.get('/api/deals?dealType=RENT&stage=OFFER');
      expect(rentals.body.total).toBe(1);
      const big = await a.get('/api/deals?minValue=500000');
      expect(big.body.total).toBe(1);
    });

    it('lets an admin filter by agent', async () => {
      await created(await signIn(AGENT_A_EMAIL));
      const admin = await signIn(ADMIN_EMAIL);
      expect(
        (await admin.get(`/api/deals?agentId=${agentA.userId}`)).body.total,
      ).toBe(1);
      expect(
        (await admin.get(`/api/deals?agentId=${agentB.userId}`)).body.total,
      ).toBe(0);
    });
  });
});
