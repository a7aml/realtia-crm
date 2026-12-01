import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import { TransactionRunner } from '../src/prisma/transaction-runner.js';
import {
  ClientStatus,
  DealStage,
  OfferStatus,
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
import { AuditService } from '../src/modules/audit/audit.service.js';
import { OfferExpiryService } from '../src/modules/offers/offer-expiry.service.js';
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
const HOUR_MS = 3_600_000;

interface OfferBody {
  id: string;
  parentOfferId: string | null;
  madeBy: 'CLIENT' | 'OWNER';
  amount: { amount: string; currency: string };
  status: OfferStatus;
}

interface DealBody {
  id: string;
  stage: DealStage;
  version: number;
  property: { status: PropertyStatus };
  offers: OfferBody[];
  moves: { forward: DealStage | null; forwardBlockedBy: string | null };
}

type Method = 'get' | 'post';
type Endpoint = [Method, string, object?];
const label = ([method, path]: Endpoint) => `${method} ${path}`;

describe('Offers (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ids: { clientOfA: string; clientOfB: string; listingOfA: string };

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
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
    await createTestAgent(context.prisma, AGENT_C_EMAIL);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'O',
        lastName: 'A',
        phone: '+6590000101',
        assignedAgentId: agentA.profileId,
      },
    });
    const client = async (agent: TestAgent, phone: string) =>
      context.prisma.client.create({
        data: {
          leadSourceId: await testLeadSourceId(context.prisma),
          firstName: 'Client',
          lastName: phone.slice(-3),
          phone,
          email: `c${phone.slice(-3)}@example.com`,
          intent: 'BUY',
          status: ClientStatus.ACTIVE,
          assignedAgentId: agent.profileId,
        },
      });
    const listing = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: agentA.profileId,
        title: 'A1',
        listingType: 'SALE',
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
    ids = {
      clientOfA: (await client(agentA, '+6590000201')).id,
      clientOfB: (await client(agentB, '+6590000202')).id,
      listingOfA: listing.id,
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
    return method === 'get' ? browser.get(path) : browser.post(path, body);
  }

  async function deal(agent: TestBrowser, clientId = ids.clientOfA) {
    const response = await agent.post('/api/deals', {
      clientId,
      propertyId: ids.listingOfA,
      dealType: 'SALE',
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as DealBody;
  }

  function ok(response: { status: number; body: unknown }, status = 200) {
    expect(response.status, JSON.stringify(response.body)).toBe(status);
    return response.body as DealBody;
  }

  const offer = (agent: TestBrowser, dealId: string, body: object = {}) =>
    agent.post(`/api/deals/${dealId}/offers`, {
      madeBy: 'CLIENT',
      amount: '950000',
      ...body,
    });

  const pending = (body: DealBody) =>
    body.offers.find((item) => item.status === 'PENDING');

  const endpoints = (dealId: string, offerId: string): Endpoint[] => [
    ['get', `/api/deals/${dealId}/offers`],
    ['post', `/api/deals/${dealId}/offers`, { madeBy: 'CLIENT', amount: '1' }],
    ['post', `/api/deals/${dealId}/offers/${offerId}/counter`, { amount: '1' }],
    ['post', `/api/deals/${dealId}/offers/${offerId}/accept`],
    ['post', `/api/deals/${dealId}/offers/${offerId}/reject`],
    ['post', `/api/deals/${dealId}/offers/${offerId}/withdraw`],
  ];

  describe('access', () => {
    it('answers 401 without a session', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      for (const endpoint of endpoints(UNKNOWN_ID, UNKNOWN_ID)) {
        expect((await call(anonymous, endpoint)).status, label(endpoint)).toBe(
          401,
        );
      }
    });

    it('lets admins and the listing agent read, never write; others get 404', async () => {
      const b = await signIn(AGENT_B_EMAIL);
      const shared = await deal(b, ids.clientOfB);
      const withOffer = ok(await offer(b, shared.id), 201);
      const offerId = withOffer.offers[0]?.id ?? UNKNOWN_ID;
      const [read, ...writes] = endpoints(shared.id, offerId);
      for (const email of [ADMIN_EMAIL, AGENT_A_EMAIL]) {
        const reader = await signIn(email);
        expect((await call(reader, read)).status, `${email} read`).toBe(200);
        for (const endpoint of writes) {
          expect((await call(reader, endpoint)).status, label(endpoint)).toBe(
            403,
          );
        }
      }
      const stranger = await signIn(AGENT_C_EMAIL);
      for (const endpoint of endpoints(shared.id, offerId)) {
        expect((await call(stranger, endpoint)).status, label(endpoint)).toBe(
          404,
        );
      }
      const list = await b.get(`/api/deals/${shared.id}/offers`);
      expect(list.status).toBe(200);
      expect(list.body.items).toHaveLength(1);
    });
  });

  describe('offer chain', () => {
    it('moves NEW → OFFER on the first offer, NEGOTIATION on a counter, then accepts', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      const first = ok(await offer(a, created.id), 201);
      expect(first.stage).toBe('OFFER');
      expect(first.offers[0]).toMatchObject({
        madeBy: 'CLIENT',
        status: 'PENDING',
        amount: { amount: '950000.00', currency: 'SGD' },
      });
      const opening = pending(first)?.id ?? '';

      const countered = ok(
        await a.post(`/api/deals/${created.id}/offers/${opening}/counter`, {
          amount: '990000',
          conditions: 'Completion in March',
        }),
      );
      expect(countered.stage).toBe('NEGOTIATION');
      expect(countered.offers.map((o) => o.status)).toEqual([
        'COUNTERED',
        'PENDING',
      ]);
      expect(pending(countered)).toMatchObject({
        madeBy: 'OWNER',
        parentOfferId: opening,
      });

      const accepted = ok(
        await a.post(
          `/api/deals/${created.id}/offers/${pending(countered)?.id}/accept`,
        ),
      );
      expect(accepted.offers[1]?.status).toBe('ACCEPTED');
      expect(accepted.property.status).toBe('UNDER_OFFER');
      expect(accepted.stage).toBe('NEGOTIATION');
      expect(accepted.moves).toMatchObject({
        forward: 'CONTRACT',
        forwardBlockedBy: null,
      });
      expect(
        await context.prisma.auditLog.count({
          where: { entityType: 'Offer' },
        }),
      ).toBe(4);
      expect(
        await context.prisma.dealStageHistory.count({
          where: { dealId: created.id },
        }),
      ).toBe(3);
    });

    it('rejects and withdraws only pending offers', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      const first = ok(await offer(a, created.id), 201);
      const id = first.offers[0]?.id ?? '';
      const rejected = ok(
        await a.post(`/api/deals/${created.id}/offers/${id}/reject`),
      );
      expect(rejected.offers[0]?.status).toBe('REJECTED');
      const again = await a.post(
        `/api/deals/${created.id}/offers/${id}/withdraw`,
      );
      expect(again.status).toBe(409);
      expect(again.body.code).toBe('OFFER_NOT_PENDING');
      const second = ok(await offer(a, created.id, { amount: '960000' }), 201);
      const withdrawn = ok(
        await a.post(
          `/api/deals/${created.id}/offers/${pending(second)?.id}/withdraw`,
        ),
      );
      expect(withdrawn.offers.map((o) => o.status)).toEqual([
        'REJECTED',
        'WITHDRAWN',
      ]);
    });

    it('keeps one pending offer, even under a race', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      const results = await Promise.all([
        offer(a, created.id),
        offer(a, created.id, { amount: '960000' }),
        offer(a, created.id, { amount: '970000' }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      for (const result of results.filter((r) => r.status === 409)) {
        expect((result.body as { code: string }).code).toBe(
          'OFFER_PENDING_EXISTS',
        );
      }
    });

    it('takes no offer after an accepted one until the deal steps back', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      const first = ok(await offer(a, created.id), 201);
      const accepted = ok(
        await a.post(
          `/api/deals/${created.id}/offers/${first.offers[0]?.id}/accept`,
        ),
      );
      const blocked = await offer(a, created.id, { amount: '1' });
      expect(blocked.body.code).toBe('OFFER_ALREADY_ACCEPTED');
      const back = ok(
        await a.post(`/api/deals/${created.id}/stage`, {
          stage: 'VIEWING',
          note: 'Buyer wants to renegotiate',
          version: accepted.version,
        }),
      );
      expect(back.offers[0]?.status).toBe('WITHDRAWN');
      expect(back.property.status).toBe('AVAILABLE');
      const again = ok(await offer(a, created.id, { amount: '930000' }), 201);
      expect(again.stage).toBe('OFFER');
    });

    it('refuses offers at CONTRACT and on closed deals', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      await context.prisma.deal.update({
        where: { id: created.id },
        data: { stage: DealStage.CONTRACT },
      });
      expect((await offer(a, created.id)).body.code).toBe(
        'OFFER_STAGE_NOT_ALLOWED',
      );
      await context.prisma.deal.update({
        where: { id: created.id },
        data: {
          stage: DealStage.LOST,
          lostReason: 'PRICE',
          lostAtStage: DealStage.OFFER,
        },
      });
      expect((await offer(a, created.id)).body.code).toBe('OFFER_DEAL_CLOSED');
    });

    it('checks the currency and the expiry', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      const usd = await offer(a, created.id, { currency: 'USD' });
      expect(usd.status).toBe(400);
      expect(usd.body.code).toBe('OFFER_CURRENCY_MISMATCH');
      const past = await offer(a, created.id, {
        expiresAt: new Date(Date.now() - HOUR_MS).toISOString(),
      });
      expect(past.body.code).toBe('OFFER_EXPIRY_IN_PAST');
      const zero = await offer(a, created.id, { amount: '0' });
      expect(zero.status).toBe(400);
    });
  });

  describe('expiry job', () => {
    it('expires pending offers past their expiry, once, with an audit row', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      const body = ok(
        await offer(a, created.id, {
          expiresAt: new Date(Date.now() + HOUR_MS).toISOString(),
        }),
        201,
      );
      const expiry = new OfferExpiryService(
        context.app.get(TransactionRunner),
        context.app.get(AuditService),
        context.app.get(NotificationsService),
      );
      expect(await expiry.expireDue(new Date(), 'job-1')).toBe(0);
      const later = new Date(Date.now() + 2 * HOUR_MS);
      expect(await expiry.expireDue(later, 'job-2')).toBe(1);
      expect(await expiry.expireDue(later, 'job-3')).toBe(0);
      const stored = await context.prisma.offer.findUniqueOrThrow({
        where: { id: body.offers[0]?.id ?? '' },
      });
      expect(stored.status).toBe('EXPIRED');
      expect(
        await context.prisma.auditLog.count({
          where: { action: 'offer.expired', actorId: null },
        }),
      ).toBe(1);
    });

    it('refuses to answer an offer whose expiry has passed', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const created = await deal(a);
      const body = ok(await offer(a, created.id), 201);
      await context.prisma.offer.update({
        where: { id: body.offers[0]?.id ?? '' },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const response = await a.post(
        `/api/deals/${created.id}/offers/${body.offers[0]?.id}/accept`,
      );
      expect(response.body.code).toBe('OFFER_EXPIRED');
    });
  });
});
