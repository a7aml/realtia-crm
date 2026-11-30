import {
  CommissionStatus,
  DealStage,
  ListingType,
  OwnerType,
  UserRole,
} from '../src/generated/prisma/client.js';
import { resolvePeriod } from '../src/common/time/agency-period.js';
import type {
  CommissionsDto,
  DashboardKpisDto,
  LeadSourcesDto,
  PipelineByStageDto,
  RevenueTrendDto,
  TopAgentsDto,
} from '../src/modules/admin-dashboard/dto/dashboard-responses.dto.js';
import { testLeadSourceId } from './support/lead-source.js';
import {
  createTestApp,
  resetState,
  type TestContext,
} from './support/test-app.js';
import { TestBrowser } from './support/test-browser.js';
import { createTestUser, TEST_PASSWORD } from './support/test-users.js';

const HOUR_MS = 60 * 60 * 1000;
const TIME_ZONE = 'Asia/Singapore';

interface DealFixture {
  agent: 'a' | 'b';
  type: ListingType;
  stage: DealStage;
  value: number;
  /** Closed (or the client was created) in this or last month. */
  when: 'this' | 'last' | 'older';
  currency?: string;
  /** Client from "Website"; otherwise from "Other". */
  leadSource?: boolean;
}

/**
 * Known rows → known totals: checks the SQL aggregates of every dashboard
 * section against the test database (docs/business/admin.md §4–5).
 */
const DEALS: DealFixture[] = [
  {
    agent: 'a',
    type: 'SALE',
    stage: 'WON',
    value: 1_000_000,
    when: 'this',
    leadSource: true,
  },
  {
    agent: 'a',
    type: 'RENT',
    stage: 'WON',
    value: 5_000,
    when: 'this',
    leadSource: true,
  },
  {
    agent: 'b',
    type: 'SALE',
    stage: 'LOST',
    value: 900_000,
    when: 'this',
    leadSource: true,
  },
  { agent: 'b', type: 'SALE', stage: 'WON', value: 500_000, when: 'last' },
  {
    agent: 'a',
    type: 'SALE',
    stage: 'NEGOTIATION',
    value: 800_000,
    when: 'older',
  },
  { agent: 'b', type: 'RENT', stage: 'NEW', value: 4_000, when: 'older' },
  // Not SGD: left out of every money total.
  {
    agent: 'a',
    type: 'SALE',
    stage: 'WON',
    value: 9_999_999,
    when: 'last',
    currency: 'USD',
  },
];

describe('Admin dashboard aggregates (e2e)', () => {
  let context: TestContext;
  let admin: TestBrowser;
  const agentIds = { a: '', b: '' };
  const now = new Date();
  const period = resolvePeriod({ preset: 'this-month' }, now, TIME_ZONE);
  const at = {
    this: new Date(period.start.getTime() + HOUR_MS),
    last: new Date(period.previous.start.getTime() + HOUR_MS),
    older: new Date(period.previous.start.getTime() - 40 * 24 * HOUR_MS),
  };

  async function createAgent(email: string, rate: string) {
    const userId = await createTestUser(context.prisma, {
      email,
      role: UserRole.AGENT,
    });
    const profile = await context.prisma.agentProfile.create({
      data: { userId, saleCommissionRate: rate },
    });
    return { userId, profileId: profile.id };
  }

  async function seedFixtures() {
    const a = await createAgent('a@example.com', '2.00');
    const b = await createAgent('b@example.com', '2.00');
    agentIds.a = a.userId;
    agentIds.b = b.userId;
    const profiles = { a: a.profileId, b: b.profileId };
    const source = await context.prisma.leadSource.create({
      data: { name: 'Website' },
    });
    const other = await testLeadSourceId(context.prisma);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'O',
        lastName: 'Wner',
        phone: '+6590000001',
      },
    });
    for (const [index, fixture] of DEALS.entries()) {
      const when = at[fixture.when];
      const currency = fixture.currency ?? 'SGD';
      const property = await context.prisma.property.create({
        data: {
          ownerId: owner.id,
          agentId: profiles[fixture.agent],
          title: `P${index}`,
          listingType: fixture.type,
          propertyType: 'CONDO',
          price: fixture.value,
          currency,
          addressLine: `${index} Road`,
          city: 'Singapore',
          country: 'SG',
        },
      });
      const client = await context.prisma.client.create({
        data: {
          firstName: 'C',
          lastName: String(index),
          phone: `+659100${String(index).padStart(4, '0')}`,
          intent: 'BUY',
          assignedAgentId: profiles[fixture.agent],
          leadSourceId: fixture.leadSource ? source.id : other,
          createdAt: when,
        },
      });
      const closed = fixture.stage === 'WON' || fixture.stage === 'LOST';
      const deal = await context.prisma.deal.create({
        data: {
          clientId: client.id,
          propertyId: property.id,
          agentId: profiles[fixture.agent],
          dealType: fixture.type,
          stage: fixture.stage,
          expectedValue: fixture.value,
          finalValue: fixture.stage === 'WON' ? fixture.value : null,
          currency,
          closedAt: closed ? when : null,
          createdAt: when,
          // A lost deal records why and where (deals.md §3).
          ...(fixture.stage === 'LOST' && {
            lostReason: 'PRICE',
            lostAtStage: 'OFFER',
          }),
        },
      });
      if (fixture.stage === 'WON' && currency === 'SGD') {
        await context.prisma.commission.create({
          data: {
            dealId: deal.id,
            agentId: profiles[fixture.agent],
            amount: fixture.value * 0.02,
            currency,
            rate: '2.00',
            status:
              fixture.when === 'this'
                ? CommissionStatus.PENDING
                : CommissionStatus.PAID,
            // A paid commission has its date and reference (commissions.md).
            ...(fixture.when !== 'this' && {
              paidAt: when,
              paymentReference: 'TEST-PAY',
            }),
            wonAt: when,
            createdAt: when,
          },
        });
      }
    }
  }

  const get = async <T>(section: string, query = ''): Promise<T> => {
    const response = await admin.get(`/api/admin/dashboard/${section}${query}`);
    expect(response.status).toBe(200);
    return response.body as T;
  };

  beforeAll(async () => {
    context = await createTestApp();
    await resetState(context);
    await createTestUser(context.prisma, {
      email: 'admin@example.com',
      role: UserRole.ADMIN,
    });
    await seedFixtures();
    admin = await new TestBrowser(context.server).init();
    await admin
      .signIn('admin@example.com', TEST_PASSWORD, '/api/auth/admin/sign-in')
      .expect(200);
  });

  afterAll(async () => {
    await context.app.close();
  });

  it('computes the KPIs for this month against last month', async () => {
    const kpis = await get<DashboardKpisDto>('kpis');

    expect(kpis.revenue).toEqual({
      total: { amount: '1005000.00', currency: 'SGD' },
      sale: { amount: '1000000.00', currency: 'SGD' },
      rent: { amount: '5000.00', currency: 'SGD' },
      previousTotal: { amount: '500000.00', currency: 'SGD' },
      changePercent: 101,
    });
    expect(kpis.winRate).toMatchObject({
      won: 2,
      lost: 1,
      rate: 0.6667,
      previousRate: 1,
    });
    expect(kpis.pipeline).toEqual({
      value: { amount: '804000.00', currency: 'SGD' },
      count: 2,
    });
    expect(kpis.activeAgents.count).toBe(2);
    expect(kpis.newClients).toMatchObject({ count: 3, previousCount: 2 });
  });

  it('narrows every figure to one agent', async () => {
    const kpis = await get<DashboardKpisDto>('kpis', `?agentId=${agentIds.b}`);

    expect(kpis.revenue.total.amount).toBe('0.00');
    expect(kpis.revenue.previousTotal.amount).toBe('500000.00');
    expect(kpis.winRate).toMatchObject({ won: 0, lost: 1, rate: 0 });
    expect(kpis.pipeline.count).toBe(1);
    expect(kpis.pipeline.value.amount).toBe('4000.00');
  });

  it('lists every open stage in order, with zero stages', async () => {
    const pipeline = await get<PipelineByStageDto>('pipeline');

    expect(pipeline.stages.map(({ stage }) => stage)).toEqual([
      'NEW',
      'VIEWING',
      'OFFER',
      'NEGOTIATION',
      'CONTRACT',
    ]);
    expect(pipeline.stages[0]).toMatchObject({ count: 1 });
    expect(pipeline.stages[1]).toMatchObject({ count: 0 });
    expect(pipeline.totalValue.amount).toBe('804000.00');
  });

  it('returns 12 months of SGD revenue, ending this month', async () => {
    const { months } = await get<RevenueTrendDto>('revenue-trend');

    expect(months).toHaveLength(12);
    expect(months[11]).toMatchObject({
      value: { amount: '1005000.00' },
      deals: 2,
    });
    expect(months[10]).toMatchObject({
      value: { amount: '500000.00' },
      deals: 1,
    });
  });

  it('ranks agents by won value in the period', async () => {
    const { agents } = await get<TopAgentsDto>('top-agents');

    expect(agents).toHaveLength(1);
    expect(agents[0]).toMatchObject({
      id: agentIds.a,
      dealsWon: 2,
      value: { amount: '1005000.00' },
      winRate: 1,
    });
  });

  it('groups clients and won deals by lead source', async () => {
    const { sources } = await get<LeadSourcesDto>('lead-sources');

    expect(sources).toContainEqual(
      expect.objectContaining({
        name: 'Website',
        clients: 3,
        wonDeals: 2,
        wonValue: { amount: '1005000.00', currency: 'SGD' },
      }),
    );
  });

  it('totals commissions by status for the period', async () => {
    const thisMonth = await get<CommissionsDto>('commissions');
    const lastMonth = await get<CommissionsDto>(
      'commissions',
      '?period=last-month',
    );
    const total = (body: CommissionsDto, status: string) =>
      body.totals.find((row) => row.status === status);

    expect(total(thisMonth, 'PENDING')).toMatchObject({
      count: 2,
      value: { amount: '20100.00' },
    });
    expect(total(lastMonth, 'PAID')).toMatchObject({
      count: 1,
      value: { amount: '10000.00' },
    });
  });

  it('agrees with the reports for the same filters (reports.md §1)', async () => {
    for (const query of ['', `?agentId=${agentIds.a}`, '?period=last-month']) {
      const kpis = await get<DashboardKpisDto>('kpis', query);
      const commissions = await get<CommissionsDto>('commissions', query);
      const report = async (name: string) => {
        const response = await admin.get(`/api/reports/${name}${query}`);
        expect(response.status).toBe(200);
        return response.body as {
          summary: Record<string, unknown>;
          table: { rows: Record<string, unknown>[] };
        };
      };
      const sales = await report('sales');
      const pipeline = await report('pipeline');
      const agents = await report('agents');
      const commissionReport = await report('commissions');

      expect(sales.summary.revenue).toEqual(kpis.revenue.total);
      expect(sales.summary.wonDeals).toBe(kpis.winRate.won);
      expect(pipeline.summary.openDeals).toBe(kpis.pipeline.count);
      expect(pipeline.summary.openValue).toEqual(kpis.pipeline.value);
      const won = agents.table.rows.reduce(
        (sum, row) => sum + Number(row.won),
        0,
      );
      const lost = agents.table.rows.reduce(
        (sum, row) => sum + Number(row.lost ?? 0),
        0,
      );
      expect(won).toBe(kpis.winRate.won);
      expect(lost).toBe(kpis.winRate.lost);
      for (const status of ['PENDING', 'APPROVED', 'PAID'] as const) {
        const dashboard = commissions.totals.find(
          (row) => row.status === status,
        );
        const fromReport = commissionReport.summary[status.toLowerCase()] as {
          count: number;
          amount: { amount: string };
        };
        expect(fromReport.count).toBe(dashboard?.count ?? 0);
        expect(fromReport.amount.amount).toBe(
          dashboard?.value.amount ?? '0.00',
        );
      }
    }
  });

  it('rejects a custom range that ends before it starts', async () => {
    const response = await admin.get(
      '/api/admin/dashboard/kpis?period=custom&from=2026-05-10&to=2026-05-01',
    );

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('DASHBOARD_INVALID_PERIOD');
  });
});
