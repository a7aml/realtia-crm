import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import { TransactionRunner } from '../src/prisma/transaction-runner.js';
import {
  ClientStatus,
  ContractStatus,
  DealStage,
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { AuditService } from '../src/modules/audit/audit.service.js';
import { ContractLifecycleService } from '../src/modules/contracts/contract-lifecycle.service.js';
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
const AGENT_A_EMAIL = 'agent.a@example.com';
const AGENT_B_EMAIL = 'agent.b@example.com';
const AGENT_C_EMAIL = 'agent.c@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';
const DAY_MS = 86_400_000;
const PDF = Buffer.from(
  '%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n',
);

interface DealBody {
  id: string;
  stage: DealStage;
  version: number;
  finalValue: { amount: string } | null;
  property: { status: PropertyStatus };
  client: { status: ClientStatus };
  contract: {
    status: ContractStatus;
    price: { amount: string };
    document: { fileName: string } | null;
    nextStatuses: ContractStatus[];
    canEdit: boolean;
    canUpload: boolean;
    canDownload: boolean;
  } | null;
  commission: {
    amount: { amount: string };
    rate: string;
    basis: string;
  } | null;
}

type Method = 'get' | 'post' | 'patch' | 'delete' | 'upload';
type Endpoint = [Method, string, object?];
const label = ([method, path]: Endpoint) => `${method} ${path}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * DAY_MS).toISOString();

describe('Contracts (e2e)', () => {
  let context: TestContext;
  const storage = new FakeStorage();
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ids: {
    ownerOfA: string;
    clientOfA: string;
    secondClientOfA: string;
    clientOfB: string;
    saleOfA: string;
    rentOfA: string;
  };

  beforeAll(async () => {
    context = await createTestApp([{ token: StorageService, value: storage }]);
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function listing(listingType: 'SALE' | 'RENT') {
    const row = await context.prisma.property.create({
      data: {
        ownerId: ids.ownerOfA,
        agentId: agentA.profileId,
        title: `A ${listingType}`,
        listingType,
        propertyType: 'CONDO',
        status: PropertyStatus.AVAILABLE,
        price: listingType === 'SALE' ? '1000000' : '4000',
        currency: 'SGD',
        addressLine: '1 Road',
        city: 'Singapore',
        district: 'Novena',
        country: 'SG',
      },
    });
    return row.id;
  }

  async function client(agent: TestAgent, phone: string) {
    const row = await context.prisma.client.create({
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
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
    await createTestAgent(context.prisma, AGENT_C_EMAIL);
    await context.prisma.agentProfile.update({
      where: { id: agentA.profileId },
      data: { saleCommissionRate: '1.50' },
    });
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'O',
        lastName: 'A',
        phone: '+6590000101',
        assignedAgentId: agentA.profileId,
      },
    });
    ids = { ownerOfA: owner.id } as typeof ids;
    ids.clientOfA = await client(agentA, '+6590000201');
    ids.secondClientOfA = await client(agentA, '+6590000202');
    ids.clientOfB = await client(agentB, '+6590000203');
    ids.saleOfA = await listing('SALE');
    ids.rentOfA = await listing('RENT');
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  function call(browser: TestBrowser, [method, path, body]: Endpoint) {
    if (method === 'get') return browser.get(path);
    if (method === 'delete') return browser.delete(path);
    if (method === 'upload') return browser.upload(path, 'file', PDF, 'c.pdf');
    return browser[method](path, body);
  }

  function ok(response: { status: number; body: unknown }, status = 200) {
    expect(response.status, JSON.stringify(response.body)).toBe(status);
    return response.body as DealBody;
  }

  /** A deal with an accepted offer of 950,000 (or 3,800 a month). */
  async function acceptedDeal(
    agent: TestBrowser,
    options: { clientId?: string; rent?: boolean } = {},
  ) {
    const deal = ok(
      await agent.post('/api/deals', {
        clientId: options.clientId ?? ids.clientOfA,
        propertyId: options.rent ? ids.rentOfA : ids.saleOfA,
        dealType: options.rent ? 'RENT' : 'SALE',
      }),
      201,
    );
    const offered = ok(
      await agent.post(`/api/deals/${deal.id}/offers`, {
        madeBy: 'CLIENT',
        amount: options.rent ? '3800' : '950000',
      }),
      201,
    );
    const offerId = (offered as unknown as { offers: { id: string }[] })
      .offers[0]?.id;
    ok(await agent.post(`/api/deals/${deal.id}/offers/${offerId}/accept`));
    return deal.id;
  }

  const createSale = (agent: TestBrowser, dealId: string, body: object = {}) =>
    agent.post(`/api/deals/${dealId}/contract`, {
      type: 'SALE',
      startDate: day(30),
      ...body,
    });

  async function sentWithPdf(agent: TestBrowser, dealId: string) {
    ok(await createSale(agent, dealId), 201);
    ok(
      await agent.upload(
        `/api/deals/${dealId}/contract/document`,
        'file',
        PDF,
        'signed.pdf',
      ),
    );
    return ok(
      await agent.post(`/api/deals/${dealId}/contract/status`, {
        status: 'SENT',
      }),
    );
  }

  const endpoints = (dealId: string): Endpoint[] => [
    ['get', `/api/deals/${dealId}/contract/document`],
    [
      'post',
      `/api/deals/${dealId}/contract`,
      { type: 'SALE', startDate: day(30) },
    ],
    ['patch', `/api/deals/${dealId}/contract`, { terms: 'x' }],
    ['post', `/api/deals/${dealId}/contract/status`, { status: 'SENT' }],
    ['upload', `/api/deals/${dealId}/contract/document`],
    ['delete', `/api/deals/${dealId}/contract`],
  ];

  describe('access', () => {
    it('answers 401 without a session', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      for (const endpoint of endpoints(UNKNOWN_ID)) {
        expect((await call(anonymous, endpoint)).status, label(endpoint)).toBe(
          401,
        );
      }
    });

    it('lets the admin download but never write; the listing agent gets 403; others 404', async () => {
      const b = await signIn(AGENT_B_EMAIL);
      const dealId = await acceptedDeal(b, { clientId: ids.clientOfB });
      ok(await createSale(b, dealId), 201);
      ok(
        await b.upload(
          `/api/deals/${dealId}/contract/document`,
          'file',
          PDF,
          'c.pdf',
        ),
      );
      const [download, ...writes] = endpoints(dealId);

      const admin = await signIn(ADMIN_EMAIL);
      expect((await call(admin, download)).status).toBe(200);
      for (const endpoint of writes) {
        expect(
          (await call(admin, endpoint)).status,
          `admin ${label(endpoint)}`,
        ).toBe(403);
      }
      const listingAgent = await signIn(AGENT_A_EMAIL);
      const seen = ok(await listingAgent.get(`/api/deals/${dealId}`));
      expect(seen.contract).toMatchObject({
        canDownload: false,
        canEdit: false,
        nextStatuses: [],
      });
      for (const endpoint of [download, ...writes]) {
        expect(
          (await call(listingAgent, endpoint)).status,
          `listing ${label(endpoint)}`,
        ).toBe(403);
      }
      const stranger = await signIn(AGENT_C_EMAIL);
      for (const endpoint of endpoints(dealId)) {
        expect(
          (await call(stranger, endpoint)).status,
          `stranger ${label(endpoint)}`,
        ).toBe(404);
      }
    });

    it('gives the deal agent a 5-minute signed link, and audits it', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a);
      ok(await createSale(a, dealId), 201);
      const missing = await a.get(`/api/deals/${dealId}/contract/document`);
      expect(missing.body.code).toBe('CONTRACT_DOCUMENT_MISSING');
      ok(
        await a.upload(
          `/api/deals/${dealId}/contract/document`,
          'file',
          PDF,
          'c.pdf',
        ),
      );
      const link = await a.get(`/api/deals/${dealId}/contract/document`);
      expect(link.status).toBe(200);
      expect(link.body.url).toMatch(
        /^https:\/\/files\.test\/.+\.pdf\?expires_at=\d+/,
      );
      const ttl =
        new Date(link.body.expiresAt as string).getTime() - Date.now();
      expect(ttl).toBeGreaterThan(4 * 60_000);
      expect(ttl).toBeLessThanOrEqual(5 * 60_000);
      expect(
        await context.prisma.auditLog.count({
          where: { action: 'contract.document_link_issued' },
        }),
      ).toBe(1);
    });
  });

  describe('create, edit, delete', () => {
    it('needs an accepted offer, defaults the price to it and moves the deal to CONTRACT', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const bare = ok(
        await a.post('/api/deals', {
          clientId: ids.secondClientOfA,
          propertyId: ids.saleOfA,
          dealType: 'SALE',
        }),
        201,
      );
      expect((await createSale(a, bare.id)).body.code).toBe(
        'CONTRACT_NO_ACCEPTED_OFFER',
      );

      const dealId = await acceptedDeal(a);
      expect(
        (await createSale(a, dealId, { type: 'RENTAL', endDate: day(400) }))
          .body.code,
      ).toBe('CONTRACT_TYPE_MISMATCH');
      const created = ok(await createSale(a, dealId), 201);
      expect(created.stage).toBe('CONTRACT');
      expect(created.contract).toMatchObject({
        status: 'DRAFT',
        price: { amount: '950000.00' },
        canEdit: true,
        canUpload: true,
        nextStatuses: ['SENT'],
      });
      expect((await createSale(a, dealId)).body.code).toBe('CONTRACT_EXISTS');
    });

    it('needs an end date after the start for a rental', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a, { rent: true });
      const base = { type: 'RENTAL', startDate: day(10) };
      expect(
        (await a.post(`/api/deals/${dealId}/contract`, base)).body.code,
      ).toBe('CONTRACT_END_DATE_REQUIRED');
      expect(
        (
          await a.post(`/api/deals/${dealId}/contract`, {
            ...base,
            endDate: day(5),
          })
        ).body.code,
      ).toBe('CONTRACT_DATES_INVALID');
      ok(
        await a.post(`/api/deals/${dealId}/contract`, {
          ...base,
          endDate: day(375),
        }),
        201,
      );
    });

    it('edits and deletes drafts only', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a);
      ok(await createSale(a, dealId), 201);
      const edited = ok(
        await a.patch(`/api/deals/${dealId}/contract`, {
          price: '960000',
          deposit: '48000',
        }),
      );
      expect(edited.contract?.price.amount).toBe('960000.00');
      ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SENT',
        }),
      );
      expect(
        (await a.patch(`/api/deals/${dealId}/contract`, { terms: 'x' })).body
          .code,
      ).toBe('CONTRACT_NOT_DRAFT');
      expect((await a.delete(`/api/deals/${dealId}/contract`)).body.code).toBe(
        'CONTRACT_NOT_DRAFT',
      );
    });

    it('deletes a draft and its stored PDF', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a);
      ok(await createSale(a, dealId), 201);
      ok(
        await a.upload(
          `/api/deals/${dealId}/contract/document`,
          'file',
          PDF,
          'c.pdf',
        ),
      );
      expect(storage.documents.size).toBe(1);
      const after = ok(await a.delete(`/api/deals/${dealId}/contract`));
      expect(after.contract).toBeNull();
      expect(after.stage).toBe('CONTRACT');
      expect(storage.documents.size).toBe(0);
    });
  });

  describe('signed PDF', () => {
    it('accepts a real PDF only, at most 10 MB, and never after signing', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a);
      ok(await createSale(a, dealId), 201);
      const path = `/api/deals/${dealId}/contract/document`;
      const fake = await a.upload(
        path,
        'file',
        Buffer.from('<html>not a pdf</html>'),
        'fake.pdf',
      );
      expect(fake.status).toBe(400);
      expect(fake.body.code).toBe('STORAGE_FILE_TYPE_NOT_ALLOWED');
      const huge = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]);
      const big = await a.upload(path, 'file', huge, 'big.pdf');
      expect(big.body.code).toBe('STORAGE_FILE_TOO_LARGE');
      expect(storage.documents.size).toBe(0);

      const first = ok(
        await a.upload(path, 'file', PDF, 'Signed contract.pdf'),
      );
      expect(first.contract?.document?.fileName).toBe('Signed contract.pdf');
      ok(await a.upload(path, 'file', PDF, 'v2.pdf'));
      expect(storage.documents.size).toBe(1);
      const doc = await context.prisma.document.findFirst({
        where: { dealId, deletedAt: null },
      });
      expect(doc).toMatchObject({
        type: 'CONTRACT',
        isPrivate: true,
        fileName: 'v2.pdf',
      });

      ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SENT',
        }),
      );
      ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SIGNED',
          signedAt: new Date().toISOString(),
        }),
      );
      expect((await a.upload(path, 'file', PDF, 'v3.pdf')).body.code).toBe(
        'CONTRACT_DOCUMENT_LOCKED',
      );
    });
  });

  describe('signing wins the deal', () => {
    it('uses the agency default an admin set, for new commissions only (agency-settings.md §3)', async () => {
      const existing = await context.prisma.agentProfile.update({
        where: { id: agentA.profileId },
        data: { saleCommissionRate: null },
      });
      expect(existing.saleCommissionRate).toBeNull();
      const admin = await signIn(ADMIN_EMAIL);
      const settings = ok(
        await admin.get('/api/admin/settings'),
      ) as unknown as {
        version: number;
        name: string;
        branchName: string | null;
        defaultRentalCommissionRate: string;
        stuckDealDays: number;
      };
      ok(
        await admin.put('/api/admin/settings', {
          version: settings.version,
          name: settings.name,
          branchName: settings.branchName,
          defaultSaleCommissionRate: 3.25,
          defaultRentalCommissionRate: Number(
            settings.defaultRentalCommissionRate,
          ),
          stuckDealDays: settings.stuckDealDays,
        }),
      );

      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a);
      await sentWithPdf(a, dealId);
      const won = ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SIGNED',
          signedAt: new Date().toISOString(),
        }),
      );
      expect(won).toMatchObject({
        commission: { rate: '3.25', amount: { amount: '30875.00' } },
      });
    });

    it('closes everything in one transaction: deal, listing, client, other deals, commission', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const b = await signIn(AGENT_B_EMAIL);
      const dealId = await acceptedDeal(a);
      const rival = ok(
        await b.post('/api/deals', {
          clientId: ids.clientOfB,
          propertyId: ids.saleOfA,
          dealType: 'SALE',
        }),
        201,
      );
      await sentWithPdf(a, dealId);
      const noDate = await a.post(`/api/deals/${dealId}/contract/status`, {
        status: 'SIGNED',
      });
      expect(noDate.body.code).toBe('CONTRACT_SIGNED_AT_INVALID');

      const won = ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SIGNED',
          signedAt: new Date().toISOString(),
        }),
      );
      expect(won).toMatchObject({
        stage: 'WON',
        finalValue: { amount: '950000.00' },
        property: { status: 'SOLD' },
        client: { status: 'CLOSED' },
        contract: { status: 'SIGNED', nextStatuses: ['COMPLETED'] },
        commission: {
          amount: { amount: '14250.00' },
          rate: '1.50',
          basis: 'SALE',
        },
      });
      const lost = await context.prisma.deal.findUniqueOrThrow({
        where: { id: rival.id },
      });
      expect(lost).toMatchObject({
        stage: 'LOST',
        lostReason: 'PROPERTY_UNAVAILABLE',
        lostNote: 'Property no longer available',
        lostAtStage: 'NEW',
      });
      const commission = await context.prisma.commission.findUniqueOrThrow({
        where: { dealId },
      });
      expect(commission.status).toBe('PENDING');
      ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'COMPLETED',
        }),
      );
    });

    it('uses the agency default rate and keeps a client with another open deal active', async () => {
      await context.prisma.agentProfile.update({
        where: { id: agentA.profileId },
        data: { saleCommissionRate: null },
      });
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a);
      ok(
        await a.post('/api/deals', {
          clientId: ids.clientOfA,
          propertyId: ids.rentOfA,
          dealType: 'RENT',
        }),
        201,
      );
      await sentWithPdf(a, dealId);
      const won = ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SIGNED',
          signedAt: new Date().toISOString(),
        }),
      );
      expect(won.commission).toMatchObject({
        amount: { amount: '19000.00' },
        rate: '2.00',
      });
      expect(won.client.status).toBe('ACTIVE');
    });

    it('rolls everything back when one part fails', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a);
      await sentWithPdf(a, dealId);
      // A commission already exists: creating the deal's commission fails.
      await context.prisma.commission.create({
        data: {
          dealId,
          agentId: agentA.profileId,
          amount: '1',
          currency: 'SGD',
        },
      });
      const response = await a.post(`/api/deals/${dealId}/contract/status`, {
        status: 'SIGNED',
        signedAt: new Date().toISOString(),
      });
      expect(response.status).toBe(500);
      const after = ok(await a.get(`/api/deals/${dealId}`));
      expect(after).toMatchObject({
        stage: 'CONTRACT',
        property: { status: 'UNDER_OFFER' },
        client: { status: 'ACTIVE' },
        contract: { status: 'SENT' },
      });
    });
  });

  describe('rental lifecycle job', () => {
    it('activates, reminds once at 60 and 30 days, expires, and is idempotent', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a, { rent: true });
      ok(
        await a.post(`/api/deals/${dealId}/contract`, {
          type: 'RENTAL',
          startDate: day(1),
          endDate: day(90),
        }),
        201,
      );
      ok(
        await a.upload(
          `/api/deals/${dealId}/contract/document`,
          'file',
          PDF,
          'lease.pdf',
        ),
      );
      ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SENT',
        }),
      );
      const won = ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SIGNED',
          signedAt: new Date().toISOString(),
        }),
      );
      expect(won.property.status).toBe('RENTED');
      // commissions.md §2: the rental rate (default 100 = one month's rent).
      expect(won.commission).toMatchObject({
        amount: { amount: '3800.00' },
        rate: '100.00',
        basis: 'RENTAL',
      });
      expect(won.contract?.nextStatuses).toEqual(['TERMINATED']);

      const job = new ContractLifecycleService(
        context.app.get(TransactionRunner),
        context.app.get(AuditService),
        context.app.get(NotificationsService),
      );
      const at = (days: number) => new Date(Date.now() + days * DAY_MS);
      expect(await job.run(at(0), 'j0')).toEqual({
        activated: 0,
        expired: 0,
        reminded60: 0,
        reminded30: 0,
      });
      expect(await job.run(at(2), 'j1')).toMatchObject({ activated: 1 });
      expect(await job.run(at(40), 'j2')).toMatchObject({
        reminded60: 1,
        reminded30: 0,
      });
      expect(await job.run(at(41), 'j3')).toMatchObject({
        reminded60: 0,
        reminded30: 0,
      });
      expect(await job.run(at(70), 'j4')).toMatchObject({ reminded30: 1 });
      expect(await job.run(at(91), 'j5')).toMatchObject({ expired: 1 });
      expect(await job.run(at(92), 'j6')).toEqual({
        activated: 0,
        expired: 0,
        reminded60: 0,
        reminded30: 0,
      });
      const contract = await context.prisma.contract.findUniqueOrThrow({
        where: { dealId },
      });
      expect(contract.status).toBe('EXPIRED');
      expect(
        await context.prisma.auditLog.count({
          where: { entityType: 'Contract', actorId: null },
        }),
      ).toBe(4);
    });

    it('terminates a rental only with a reason', async () => {
      const a = await signIn(AGENT_A_EMAIL);
      const dealId = await acceptedDeal(a, { rent: true });
      ok(
        await a.post(`/api/deals/${dealId}/contract`, {
          type: 'RENTAL',
          startDate: day(1),
          endDate: day(365),
        }),
        201,
      );
      ok(
        await a.upload(
          `/api/deals/${dealId}/contract/document`,
          'file',
          PDF,
          'lease.pdf',
        ),
      );
      ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SENT',
        }),
      );
      ok(
        await a.post(`/api/deals/${dealId}/contract/status`, {
          status: 'SIGNED',
          signedAt: new Date().toISOString(),
        }),
      );
      const path = `/api/deals/${dealId}/contract/status`;
      expect((await a.post(path, { status: 'TERMINATED' })).body.code).toBe(
        'CONTRACT_TERMINATION_REASON_REQUIRED',
      );
      expect((await a.post(path, { status: 'ACTIVE' })).body.code).toBe(
        'CONTRACT_INVALID_STATUS_TRANSITION',
      );
      const ended = ok(
        await a.post(path, {
          status: 'TERMINATED',
          terminationReason: 'Tenant relocated',
        }),
      );
      expect(ended.contract?.status).toBe('TERMINATED');
    });
  });
});
