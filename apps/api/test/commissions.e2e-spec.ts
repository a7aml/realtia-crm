import {
  ClientStatus,
  CommissionStatus,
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
const AGENT_A_EMAIL = 'agent.a@example.com';
const AGENT_B_EMAIL = 'agent.b@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';
const DAY_MS = 86_400_000;

interface CommissionBody {
  id: string;
  status: CommissionStatus;
  amount: { amount: string };
  rate: string | null;
  basis: string | null;
  paymentReference: string | null;
  nextStatuses: CommissionStatus[];
  canAdjust: boolean;
  adjustments: {
    oldAmount: { amount: string };
    newAmount: { amount: string };
    reason: string;
  }[];
  history: { action: string }[];
}

type Method = 'get' | 'post';
type Endpoint = [Method, string, object?];
const label = ([method, path]: Endpoint) => `${method} ${path}`;
const localDay = (offsetDays: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(
    new Date(Date.now() + offsetDays * DAY_MS),
  );

describe('Commissions (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let seq = 0;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetState(context);
    seq = 0;
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
  });

  /** A won deal of `agent` with a commission in `status`. */
  async function commission(
    agent: TestAgent,
    status: CommissionStatus = CommissionStatus.PENDING,
    options: {
      basis?: 'SALE' | 'RENTAL';
      amount?: string;
      wonDaysAgo?: number;
    } = {},
  ): Promise<string> {
    seq += 1;
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'O',
        lastName: String(seq),
        phone: `+65910000${String(seq).padStart(2, '0')}`,
        assignedAgentId: agent.profileId,
      },
    });
    const isRental = options.basis === 'RENTAL';
    const property = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: agent.profileId,
        title: `P${seq}`,
        listingType: isRental ? ListingType.RENT : ListingType.SALE,
        propertyType: 'CONDO',
        status: isRental ? PropertyStatus.RENTED : PropertyStatus.SOLD,
        price: '1000000',
        currency: 'SGD',
        addressLine: '1 Road',
        city: 'Singapore',
        country: 'SG',
      },
    });
    const client = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'C',
        lastName: String(seq),
        phone: `+65920000${String(seq).padStart(2, '0')}`,
        intent: 'BUY',
        status: ClientStatus.CLOSED,
        assignedAgentId: agent.profileId,
      },
    });
    const wonAt = new Date(Date.now() - (options.wonDaysAgo ?? 1) * DAY_MS);
    const deal = await context.prisma.deal.create({
      data: {
        clientId: client.id,
        propertyId: property.id,
        agentId: agent.profileId,
        dealType: isRental ? ListingType.RENT : ListingType.SALE,
        stage: DealStage.WON,
        expectedValue: '1000000',
        finalValue: '1000000',
        currency: 'SGD',
        closedAt: wonAt,
      },
    });
    const row = await context.prisma.commission.create({
      data: {
        dealId: deal.id,
        agentId: agent.profileId,
        amount: options.amount ?? '20000',
        currency: 'SGD',
        rate: '2.00',
        basis: options.basis ?? 'SALE',
        status,
        wonAt,
        ...(status === CommissionStatus.PAID && {
          paidAt: wonAt,
          paymentReference: 'OLD-1',
        }),
        ...(status === CommissionStatus.CANCELLED && {
          cancelReason: 'ERROR' as const,
        }),
      },
    });
    return row.id;
  }

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  const call = (browser: TestBrowser, [method, path, body]: Endpoint) =>
    method === 'get' ? browser.get(path) : browser.post(path, body);

  const writes = (id: string): Endpoint[] => [
    ['post', '/api/commissions/approve', { ids: [id] }],
    [
      'post',
      '/api/commissions/pay',
      { ids: [id], paidAt: localDay(0), paymentReference: 'R1' },
    ],
    ['post', `/api/commissions/${id}/adjust`, { amount: '1', reason: 'x' }],
    ['post', `/api/commissions/${id}/cancel`, { reason: 'ERROR' }],
  ];
  const reads = (id: string): Endpoint[] => [
    ['get', '/api/commissions'],
    ['get', '/api/commissions/totals'],
    ['get', `/api/commissions/${id}`],
  ];

  describe('access', () => {
    it('answers 401 without a session', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      for (const endpoint of [...reads(UNKNOWN_ID), ...writes(UNKNOWN_ID)]) {
        expect((await call(anonymous, endpoint)).status, label(endpoint)).toBe(
          401,
        );
      }
    });

    it('lets an agent read only their own, and never write (403)', async () => {
      const own = await commission(agentA);
      const other = await commission(agentB);
      const a = await signIn(AGENT_A_EMAIL);
      const list = await a.get('/api/commissions');
      expect(list.status).toBe(200);
      expect(list.body.total).toBe(1);
      expect(list.body.items[0]).toMatchObject({
        id: own,
        nextStatuses: [],
        canAdjust: false,
      });
      expect((await a.get(`/api/commissions/${own}`)).status).toBe(200);
      expect((await a.get(`/api/commissions/${other}`)).status).toBe(404);
      const totals = await a.get('/api/commissions/totals');
      expect(totals.body.pending).toEqual({
        count: 1,
        amount: { amount: '20000.00', currency: 'SGD' },
      });
      for (const endpoint of writes(own)) {
        expect((await call(a, endpoint)).status, label(endpoint)).toBe(403);
      }
      // The agent filter is for admins: an agent still sees only their own.
      const sneaky = await a.get(`/api/commissions?agentId=${agentB.userId}`);
      expect(sneaky.body.total).toBe(1);
    });

    it('lets an admin read all and filter by agent', async () => {
      await commission(agentA);
      await commission(agentB);
      const admin = await signIn(ADMIN_EMAIL);
      expect((await admin.get('/api/commissions')).body.total).toBe(2);
      const onlyB = await admin.get(
        `/api/commissions?agentId=${agentB.userId}`,
      );
      expect(onlyB.body.total).toBe(1);
      expect(onlyB.body.items[0].nextStatuses).toEqual([
        'APPROVED',
        'CANCELLED',
      ]);
    });
  });

  describe('workflow', () => {
    it('approves and pays in bulk, with history in the audit log', async () => {
      const ids = [await commission(agentA), await commission(agentB)];
      const admin = await signIn(ADMIN_EMAIL);
      const approved = await admin.post('/api/commissions/approve', { ids });
      expect(approved.status).toBe(200);
      expect(
        (approved.body as { items: CommissionBody[] }).items.map(
          (c) => c.status,
        ),
      ).toEqual(['APPROVED', 'APPROVED']);
      const paid = await admin.post('/api/commissions/pay', {
        ids,
        paidAt: localDay(0),
        paymentReference: 'PAY-2026-11-01',
      });
      expect(paid.status).toBe(200);
      for (const item of paid.body.items as CommissionBody[]) {
        expect(item).toMatchObject({
          status: 'PAID',
          paymentReference: 'PAY-2026-11-01',
        });
      }
      const detail = (await admin.get(`/api/commissions/${ids[0]}`))
        .body as CommissionBody;
      expect(detail.history.map((h) => h.action)).toEqual([
        'commission.paid',
        'commission.approved',
      ]);
      expect(detail.nextStatuses).toEqual([]);
    });

    it('is all-or-nothing when one commission is in the wrong status', async () => {
      const pending = await commission(agentA);
      const paid = await commission(agentA, CommissionStatus.PAID);
      const admin = await signIn(ADMIN_EMAIL);
      const response = await admin.post('/api/commissions/approve', {
        ids: [pending, paid],
      });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('COMMISSION_INVALID_STATUS_TRANSITION');
      expect(response.body.details).toEqual([
        { field: paid, message: 'is PAID' },
      ]);
      const still = await context.prisma.commission.findUniqueOrThrow({
        where: { id: pending },
      });
      expect(still.status).toBe('PENDING');
      const missing = await admin.post('/api/commissions/approve', {
        ids: [pending, UNKNOWN_ID],
      });
      expect(missing.status).toBe(404);
    });

    it('pays only approved commissions, with a date not in the future', async () => {
      const id = await commission(agentA);
      const admin = await signIn(ADMIN_EMAIL);
      const early = await admin.post('/api/commissions/pay', {
        ids: [id],
        paidAt: localDay(0),
        paymentReference: 'R',
      });
      expect(early.body.code).toBe('COMMISSION_INVALID_STATUS_TRANSITION');
      await admin.post('/api/commissions/approve', { ids: [id] });
      const future = await admin.post('/api/commissions/pay', {
        ids: [id],
        paidAt: localDay(2),
        paymentReference: 'R',
      });
      expect(future.body.code).toBe('COMMISSION_PAID_AT_INVALID');
      const noRef = await admin.post('/api/commissions/pay', {
        ids: [id],
        paidAt: localDay(0),
        paymentReference: ' ',
      });
      expect(noRef.status).toBe(400);
    });

    it('adjusts pending or approved amounts with a reason, and keeps every change', async () => {
      const id = await commission(agentA);
      const admin = await signIn(ADMIN_EMAIL);
      const first = await admin.post(`/api/commissions/${id}/adjust`, {
        amount: '18000',
        reason: 'Fee discount',
      });
      expect(first.status).toBe(200);
      await admin.post('/api/commissions/approve', { ids: [id] });
      const second = (
        await admin.post(`/api/commissions/${id}/adjust`, {
          amount: '0',
          reason: 'Waived',
        })
      ).body as CommissionBody;
      expect(second.amount.amount).toBe('0.00');
      expect(
        second.adjustments.map((a) => [a.oldAmount.amount, a.newAmount.amount]),
      ).toEqual([
        ['18000.00', '0.00'],
        ['20000.00', '18000.00'],
      ]);
      expect(
        (
          await admin.post(`/api/commissions/${id}/adjust`, {
            amount: '-1',
            reason: 'x',
          })
        ).status,
      ).toBe(400);
      const paid = await commission(agentA, CommissionStatus.PAID);
      const locked = await admin.post(`/api/commissions/${paid}/adjust`, {
        amount: '1',
        reason: 'x',
      });
      expect(locked.body.code).toBe('COMMISSION_NOT_ADJUSTABLE');
    });

    it('cancels with a reason; OTHER needs a note; PAID cannot be cancelled', async () => {
      const id = await commission(agentA);
      const admin = await signIn(ADMIN_EMAIL);
      const noNote = await admin.post(`/api/commissions/${id}/cancel`, {
        reason: 'OTHER',
      });
      expect(noNote.body.code).toBe('COMMISSION_CANCEL_NOTE_REQUIRED');
      const cancelled = await admin.post(`/api/commissions/${id}/cancel`, {
        reason: 'DEAL_FELL_THROUGH',
      });
      expect(cancelled.body).toMatchObject({
        status: 'CANCELLED',
        cancelReason: 'DEAL_FELL_THROUGH',
      });
      const paid = await commission(agentA, CommissionStatus.PAID);
      const refused = await admin.post(`/api/commissions/${paid}/cancel`, {
        reason: 'ERROR',
      });
      expect(refused.body.code).toBe('COMMISSION_INVALID_STATUS_TRANSITION');
    });
  });

  describe('filters and totals', () => {
    it('filters by status, type and won period, and totals per status', async () => {
      await commission(agentA, CommissionStatus.PENDING, { amount: '1000' });
      await commission(agentA, CommissionStatus.APPROVED, {
        basis: 'RENTAL',
        amount: '4500',
      });
      await commission(agentA, CommissionStatus.PAID, {
        amount: '3000',
        wonDaysAgo: 400,
      });
      const admin = await signIn(ADMIN_EMAIL);
      expect(
        (await admin.get('/api/commissions?status=APPROVED')).body.total,
      ).toBe(1);
      expect(
        (await admin.get('/api/commissions?basis=RENTAL')).body.total,
      ).toBe(1);
      expect(
        (await admin.get('/api/commissions?period=this-year')).body.total,
      ).toBeLessThanOrEqual(2);
      const all = await admin.get('/api/commissions/totals');
      expect(all.body).toMatchObject({
        pending: { count: 1, amount: { amount: '1000.00' } },
        approved: { count: 1, amount: { amount: '4500.00' } },
        paid: { count: 1, amount: { amount: '3000.00' } },
      });
      const custom = await admin.get(
        `/api/commissions/totals?period=custom&from=${localDay(-10)}&to=${localDay(0)}`,
      );
      expect(custom.body.paid.count).toBe(0);
      const sorted = await admin.get('/api/commissions?sort=amount&order=asc');
      expect(
        (sorted.body as { items: CommissionBody[] }).items.map(
          (c) => c.amount.amount,
        ),
      ).toEqual(['1000.00', '3000.00', '4500.00']);
    });
  });
});
