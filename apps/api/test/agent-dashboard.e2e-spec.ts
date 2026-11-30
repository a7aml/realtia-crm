import {
  ActivityType,
  ClientStatus,
  DealStage,
  OwnerType,
  PropertyStatus,
  TaskPriority,
  TaskStatus,
  UserRole,
  ViewingStatus,
} from '../src/generated/prisma/client.js';
import type {
  AgentActivityDto,
  AgentPipelineDto,
  AgentSalesDto,
  AgentSummaryDto,
  DueTasksDto,
  TodayViewingsDto,
} from '../src/modules/agent-dashboard/dto/agent-dashboard-responses.dto.js';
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

// Wednesday 18 Nov 2026, 12:00 in Singapore: every period boundary is fixed.
const NOW = new Date('2026-11-18T04:00:00Z');
const at = (iso: string) => new Date(iso);
const ADMIN_EMAIL = 'admin@example.com';
const CLIENT_EMAIL = 'client.portal@example.com';
const AGENT_A_EMAIL = 'agent.a@example.com';
const AGENT_B_EMAIL = 'agent.b@example.com';
const LONG_NOTE =
  'Prefers a high floor with an unblocked view, near an MRT station and good schools nearby.';

const SECTIONS = [
  '/api/agent/dashboard/summary',
  '/api/agent/dashboard/viewings/today',
  '/api/agent/dashboard/tasks/due',
  '/api/agent/dashboard/pipeline',
  '/api/agent/dashboard/activity',
  '/api/agent/dashboard/sales',
];

interface Sections {
  '/api/agent/dashboard/summary': AgentSummaryDto;
  '/api/agent/dashboard/viewings/today': TodayViewingsDto;
  '/api/agent/dashboard/tasks/due': DueTasksDto;
  '/api/agent/dashboard/pipeline': AgentPipelineDto;
  '/api/agent/dashboard/activity': AgentActivityDto;
  '/api/agent/dashboard/sales': AgentSalesDto;
}

/** A section's body, typed by its path. */
async function section<P extends keyof Sections>(
  browser: TestBrowser,
  path: P,
): Promise<Sections[P]> {
  return (await browser.get(path)).body as Sections[P];
}

describe('Agent dashboard (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
    vi.useRealTimers();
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
    await seedAgentA();
    await seedAgentB();
  });

  const db = () => context.prisma;

  async function owner(agent: TestAgent, phone: string) {
    return (
      await db().owner.create({
        data: {
          type: OwnerType.BOTH,
          firstName: 'O',
          lastName: phone,
          phone,
          assignedAgentId: agent.profileId,
        },
      })
    ).id;
  }

  async function property(agent: TestAgent, ownerId: string, title: string) {
    return (
      await db().property.create({
        data: {
          ownerId,
          agentId: agent.profileId,
          title,
          status: PropertyStatus.AVAILABLE,
          listingType: 'SALE',
          propertyType: 'CONDO',
          price: '1200000',
          currency: 'SGD',
          addressLine: '1 Road',
          city: 'Singapore',
          district: 'Bishan',
          country: 'SG',
          bedrooms: 3,
          sizeSqm: '100',
        },
      })
    ).id;
  }

  async function client(
    agent: TestAgent,
    phone: string,
    createdAt: string,
    notes: string | null = null,
  ) {
    return (
      await db().client.create({
        data: {
          leadSourceId: await testLeadSourceId(db()),
          firstName: 'Client',
          lastName: phone.slice(-2),
          phone,
          intent: 'BUY',
          status: ClientStatus.ACTIVE,
          assignedAgentId: agent.profileId,
          createdAt: at(createdAt),
          notes,
        },
      })
    ).id;
  }

  const ids: Record<string, string> = {};

  async function seedAgentA() {
    const ownerId = await owner(agentA, '+6590000001');
    ids.alpha = await property(agentA, ownerId, 'Alpha');
    ids.beta = await property(agentA, ownerId, 'Beta');
    ids.c1 = await client(
      agentA,
      '+6590000011',
      '2026-11-05T02:00:00Z',
      LONG_NOTE,
    );
    ids.c2 = await client(agentA, '+6590000012', '2026-10-10T02:00:00Z');
    ids.c3 = await client(agentA, '+6590000013', '2026-11-10T02:00:00Z');
    const deal = async (
      stage: DealStage,
      values: {
        expected?: string;
        final?: string;
        currency?: string;
        closedAt?: string;
        clientId?: string;
        propertyId?: string;
      },
    ) =>
      (
        await db().deal.create({
          data: {
            agentId: agentA.profileId,
            clientId: values.clientId ?? ids.c1,
            propertyId: values.propertyId ?? ids.alpha,
            dealType: 'SALE',
            stage,
            // A lost deal records why and where (deals.md §3).
            ...(stage === DealStage.LOST && {
              lostReason: 'PRICE',
              lostAtStage: DealStage.OFFER,
            }),
            currency: values.currency ?? 'SGD',
            expectedValue: values.expected ?? null,
            finalValue: values.final ?? null,
            closedAt: values.closedAt ? at(values.closedAt) : null,
          },
        })
      ).id;
    ids.d1 = await deal(DealStage.NEW, { expected: '1000000' });
    ids.d2 = await deal(DealStage.OFFER, {
      expected: '500000',
      clientId: ids.c3,
    });
    ids.d3 = await deal(DealStage.OFFER, {
      expected: '300000',
      currency: 'USD',
      // One open deal per client + listing (deals.md §2).
      propertyId: ids.beta,
    });
    ids.d4 = await deal(DealStage.NEGOTIATION, {
      propertyId: await property(agentA, ownerId, 'Delta'),
    });
    await deal(DealStage.WON, {
      final: '2000000',
      closedAt: '2026-11-10T03:00:00Z',
    });
    await deal(DealStage.WON, {
      final: '1000000',
      closedAt: '2026-10-15T03:00:00Z',
    });
    await deal(DealStage.LOST, { closedAt: '2026-11-11T03:00:00Z' });

    const task = (
      title: string,
      values: {
        dueAt: string;
        status?: TaskStatus;
        priority?: TaskPriority;
        link?: object;
      },
    ) =>
      db().task.create({
        data: {
          title,
          dueAt: at(values.dueAt),
          status: values.status ?? TaskStatus.TODO,
          priority: values.priority ?? TaskPriority.MEDIUM,
          assignedToId: agentA.userId,
          createdById: agentA.userId,
          ...values.link,
        },
      });
    await task('Send the offer letter', {
      dueAt: '2026-11-18T06:00:00Z',
      link: { dealId: ids.d2 },
    });
    await task('Chase documents', {
      dueAt: '2026-11-15T02:00:00Z',
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.LOW,
      link: { clientId: ids.c1 },
    });
    await task('Already done', {
      dueAt: '2026-11-18T05:00:00Z',
      status: TaskStatus.DONE,
    });
    await task('Tomorrow', {
      dueAt: '2026-11-19T05:00:00Z',
      priority: TaskPriority.HIGH,
    });
    await task('Photo shoot', {
      dueAt: '2026-11-18T10:00:00Z',
      priority: TaskPriority.HIGH,
      link: { propertyId: ids.beta },
    });

    const viewing = (scheduledAt: string, status: ViewingStatus) =>
      db().viewing.create({
        data: {
          agentId: agentA.profileId,
          clientId: ids.c1,
          propertyId: ids.alpha,
          scheduledAt: at(scheduledAt),
          status,
        },
      });
    await viewing('2026-11-12T02:00:00Z', ViewingStatus.COMPLETED);
    await viewing('2026-10-20T02:00:00Z', ViewingStatus.COMPLETED);
    await viewing('2026-11-18T08:00:00Z', ViewingStatus.CONFIRMED);
    await viewing('2026-11-18T09:00:00Z', ViewingStatus.CANCELLED);
    await viewing('2026-11-25T02:00:00Z', ViewingStatus.REQUESTED);

    const activity = (subject: string, occurredAt: string, link: object) =>
      db().activity.create({
        data: {
          type: ActivityType.CALL,
          subject,
          occurredAt: at(occurredAt),
          createdById: agentA.userId,
          ...link,
        },
      });
    await activity('Called about the offer', '2026-11-17T03:00:00Z', {
      clientId: ids.c1,
    });
    await activity('Noted the budget', '2026-11-16T03:00:00Z', {
      dealId: ids.d1,
    });
  }

  async function seedAgentB() {
    const ownerId = await owner(agentB, '+6590000002');
    const propertyId = await property(agentB, ownerId, 'Gamma');
    const clientId = await client(
      agentB,
      '+6590000021',
      '2026-11-06T02:00:00Z',
    );
    await db().deal.create({
      data: {
        agentId: agentB.profileId,
        clientId,
        propertyId,
        dealType: 'SALE',
        stage: DealStage.NEW,
        currency: 'SGD',
        expectedValue: '9999999',
      },
    });
    await db().viewing.create({
      data: {
        agentId: agentB.profileId,
        clientId,
        propertyId,
        scheduledAt: at('2026-11-18T07:00:00Z'),
        status: ViewingStatus.CONFIRMED,
      },
    });
    await db().activity.create({
      data: {
        type: ActivityType.NOTE,
        subject: 'B only',
        occurredAt: at('2026-11-17T05:00:00Z'),
        createdById: agentB.userId,
      },
    });
  }

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  it('answers 401 without a session and 403 for admins and clients', async () => {
    const anonymous = await new TestBrowser(context.server).init();
    const admin = await signIn(ADMIN_EMAIL);
    const portal = await signIn(CLIENT_EMAIL);
    for (const path of SECTIONS) {
      expect((await anonymous.get(path)).status, path).toBe(401);
      expect((await admin.get(path)).status, path).toBe(403);
      expect((await portal.get(path)).status, path).toBe(403);
    }
  });

  it('computes the summary for this month', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const response = await agent.get('/api/agent/dashboard/summary');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      period: {
        start: '2026-10-31T16:00:00.000Z',
        end: '2026-11-30T16:00:00.000Z',
      },
      todayViewings: 1,
      todayTasks: 3,
      activeDeals: {
        count: 4,
        value: { amount: '1500000.00', currency: 'SGD' },
      },
      viewings: { count: 1, previousCount: 1, changePercent: 0, upcoming: 2 },
      newLeads: { count: 2, previousCount: 1, changePercent: 100 },
      dealsWon: {
        count: 1,
        value: { amount: '2000000.00', currency: 'SGD' },
        previousCount: 1,
        previousValue: { amount: '1000000.00', currency: 'SGD' },
        changePercent: 100,
      },
    });
  });

  it('compares this week with last week', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const week = (
      await agent
        .get('/api/agent/dashboard/summary')
        .query({ period: 'this-week' })
    ).body;
    expect(week.period.start).toBe('2026-11-15T16:00:00.000Z');
    expect(week.viewings).toMatchObject({
      count: 0,
      previousCount: 1,
      upcoming: 1,
    });
    expect(
      (
        await agent
          .get('/api/agent/dashboard/summary')
          .query({ period: 'this-year' })
      ).status,
    ).toBe(400);
  });

  it("lists today's viewings with a short client note", async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const { items } = await section(
      agent,
      '/api/agent/dashboard/viewings/today',
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      scheduledAt: '2026-11-18T08:00:00.000Z',
      endsAt: '2026-11-18T08:30:00.000Z',
      status: 'CONFIRMED',
      property: {
        name: 'Alpha',
        district: 'Bishan',
        bedrooms: 3,
        sizeSqm: '100.00',
        price: { amount: '1200000.00' },
      },
    });
    expect(items[0]?.clientNote).toHaveLength(80);
    expect(items[0]?.clientNote?.endsWith('…')).toBe(true);
  });

  it('lists open tasks due today or overdue, with category and urgency', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const { items } = await section(agent, '/api/agent/dashboard/tasks/due');
    expect(
      items.map(
        (item: { title: string; category: string; isUrgent: boolean }) => [
          item.title,
          item.category,
          item.isUrgent,
        ],
      ),
    ).toEqual([
      ['Chase documents', 'Client', true],
      ['Send the offer letter', 'Deal', false],
      ['Photo shoot', 'Property', true],
    ]);
    expect(items[1].relatedTo).toEqual({
      type: 'Deal',
      id: ids.d2,
      name: 'Alpha',
    });
  });

  it('builds the pipeline with SGD totals and next steps', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const pipeline = await section(agent, '/api/agent/dashboard/pipeline');
    expect(pipeline.activeDeals).toBe(4);
    expect(pipeline.totalValue).toEqual({
      amount: '1500000.00',
      currency: 'SGD',
    });
    const offer = pipeline.stages.find(
      (stage: { stage: string }) => stage.stage === 'OFFER',
    );
    expect(offer).toMatchObject({ count: 2, total: { amount: '500000.00' } });
    expect(offer?.deals[0]).toMatchObject({
      id: ids.d2,
      nextStep: 'Send the offer letter',
    });
    expect(offer?.deals[1]).toMatchObject({
      id: ids.d3,
      value: { amount: '300000.00', currency: 'USD' },
      nextStep: null,
    });
    const negotiation = pipeline.stages.find(
      (stage: { stage: string }) => stage.stage === 'NEGOTIATION',
    );
    expect(negotiation?.deals[0]?.value).toBeNull();
  });

  it("shows only the agent's own activities, newest first", async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const { items } = await section(agent, '/api/agent/dashboard/activity');
    expect(items.map((item) => item.subject)).toEqual([
      'Called about the offer',
      'Noted the budget',
    ]);
    expect(items[1].record).toEqual({
      type: 'Deal',
      id: ids.d1,
      name: 'Alpha',
    });
  });

  it('totals the sales of this year and the last six months', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const sales = await section(agent, '/api/agent/dashboard/sales');
    expect(sales).toMatchObject({
      year: 2026,
      yearCount: 2,
      yearValue: { amount: '3000000.00' },
    });
    expect(
      sales.monthly.map((month: { month: string; count: number }) => [
        month.month,
        month.count,
      ]),
    ).toEqual([
      ['2026-06', 0],
      ['2026-07', 0],
      ['2026-08', 0],
      ['2026-09', 0],
      ['2026-10', 1],
      ['2026-11', 1],
    ]);
  });

  it("never mixes in another agent's data", async () => {
    const agent = await signIn(AGENT_B_EMAIL);
    const summary = (await agent.get('/api/agent/dashboard/summary')).body;
    expect(summary).toMatchObject({
      todayViewings: 1,
      todayTasks: 0,
      activeDeals: { count: 1, value: { amount: '9999999.00' } },
    });
    const { items: activity } = await section(
      agent,
      '/api/agent/dashboard/activity',
    );
    expect(activity.map((item) => item.subject)).toEqual(['B only']);
  });
});
