import {
  ClientStatus,
  DealStage,
  ListingType,
  OwnerType,
  PropertyStatus,
  TaskStatus,
  UserRole,
  UserStatus,
  ViewingStatus,
} from '../src/generated/prisma/client.js';
import { ReassignmentRunner } from '../src/modules/reassignment/reassignment-runner.service.js';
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
const DAY_MS = 86_400_000;

interface Preview {
  counts: Record<string, number>;
  total: number;
  runsAsJob: boolean;
  conflicts: { viewingId: string }[];
  snapshot: string;
}

describe('Reassignment (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let agentC: TestAgent;
  let adminId: string;
  let ids: {
    owner: string;
    property: string;
    client: string;
    otherClient: string;
    openDeal: string;
    wonDeal: string;
    upcoming: string;
    past: string;
    clientTask: string;
    dealTask: string;
    doneTask: string;
    ownerTask: string;
    otherAgentTask: string;
  };

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  const at = (days: number, hour = 2) => {
    const date = new Date(Date.now() + days * DAY_MS);
    date.setUTCHours(hour, 0, 0, 0);
    return date;
  };

  beforeEach(async () => {
    await resetState(context);
    adminId = await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
    agentC = await createTestAgent(context.prisma, AGENT_C_EMAIL);
    const db = context.prisma;
    const owner = await db.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'Owen',
        lastName: 'Owner',
        phone: '+6590000101',
        assignedAgentId: agentA.profileId,
      },
    });
    const listing = (agent: TestAgent, ownerId: string, title: string) =>
      db.property.create({
        data: {
          ownerId,
          agentId: agent.profileId,
          title,
          listingType: ListingType.SALE,
          propertyType: 'CONDO',
          status: PropertyStatus.AVAILABLE,
          price: '1000000',
          currency: 'SGD',
          addressLine: '1 Road',
          city: 'Singapore',
          country: 'SG',
        },
      });
    const property = await listing(agentA, owner.id, 'A listing');
    const ownerOfB = await db.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'Bea',
        lastName: 'Owner',
        phone: '+6590000102',
        assignedAgentId: agentB.profileId,
      },
    });
    const listingOfB = await listing(agentB, ownerOfB.id, 'B listing');
    const client = async (phone: string) =>
      db.client.create({
        data: {
          leadSourceId: await testLeadSourceId(db),
          firstName: 'Cara',
          lastName: phone.slice(-3),
          phone,
          intent: 'BUY',
          status: ClientStatus.ACTIVE,
          assignedAgentId: agentA.profileId,
        },
      });
    const c1 = await client('+6590000201');
    const c2 = await client('+6590000202');
    const deal = (stage: DealStage, clientId: string, propertyId: string) =>
      db.deal.create({
        data: {
          clientId,
          propertyId,
          agentId: agentA.profileId,
          dealType: ListingType.SALE,
          stage,
          currency: 'SGD',
          expectedValue: '1000000',
          ...(stage === DealStage.WON && {
            finalValue: '990000',
            closedAt: new Date(),
          }),
        },
      });
    const openDeal = await deal(DealStage.OFFER, c1.id, listingOfB.id);
    const wonDeal = await deal(DealStage.WON, c1.id, property.id);
    const viewing = (scheduledAt: Date, status: ViewingStatus) =>
      db.viewing.create({
        data: {
          clientId: c1.id,
          propertyId: listingOfB.id,
          agentId: agentA.profileId,
          scheduledAt,
          status,
        },
      });
    const upcoming = await viewing(at(3), ViewingStatus.REQUESTED);
    const past = await viewing(at(-3), ViewingStatus.COMPLETED);
    const task = (
      data: object,
      assignedToId = agentA.userId,
      status: TaskStatus = TaskStatus.TODO,
    ) =>
      db.task.create({
        data: {
          title: 'T',
          assignedToId,
          createdById: assignedToId,
          status,
          ...data,
        },
      });
    ids = {
      owner: owner.id,
      property: property.id,
      client: c1.id,
      otherClient: c2.id,
      openDeal: openDeal.id,
      wonDeal: wonDeal.id,
      upcoming: upcoming.id,
      past: past.id,
      clientTask: (await task({ clientId: c1.id })).id,
      dealTask: (await task({ dealId: openDeal.id })).id,
      doneTask: (
        await task({ clientId: c1.id }, agentA.userId, TaskStatus.DONE)
      ).id,
      ownerTask: (await task({ ownerId: owner.id })).id,
      otherAgentTask: (await task({ clientId: c1.id }, agentC.userId)).id,
    };
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  const selected = () => ({
    mode: 'SELECTED',
    toAgentId: agentB.userId,
    clientIds: [ids.client],
    ownerIds: [ids.owner],
  });

  async function preview(admin: TestBrowser, body: object = selected()) {
    const response = await admin.post('/api/admin/reassignments/preview', body);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return response.body as Preview;
  }

  const agentOf = async (table: 'deal' | 'viewing', id: string) =>
    table === 'deal'
      ? (await context.prisma.deal.findUniqueOrThrow({ where: { id } })).agentId
      : (await context.prisma.viewing.findUniqueOrThrow({ where: { id } }))
          .agentId;
  const taskHolder = async (id: string) =>
    (await context.prisma.task.findUniqueOrThrow({ where: { id } }))
      .assignedToId;

  describe('access', () => {
    const endpoints: [string, string, object?][] = [
      ['post', '/api/admin/reassignments/preview', {}],
      ['post', '/api/admin/reassignments/confirm', {}],
      [
        'get',
        '/api/admin/reassignments/jobs/0190a0b0-0000-7000-8000-000000000000',
      ],
      ['get', '/api/admin/reassignments/unassigned'],
    ];

    it('answers 401 without a session and 403 to agents', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      const agent = await signIn(AGENT_A_EMAIL);
      for (const [method, path, body] of endpoints) {
        const call = (b: TestBrowser) =>
          method === 'get' ? b.get(path) : b.post(path, body);
        expect((await call(anonymous)).status, `${method} ${path}`).toBe(401);
        expect((await call(agent)).status, `${method} ${path}`).toBe(403);
      }
    });
  });

  describe('selected records', () => {
    it('previews what moves without changing anything', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const result = await preview(admin);
      expect(result.counts).toEqual({
        clients: 1,
        owners: 1,
        properties: 1,
        openDeals: 1,
        upcomingViewings: 1,
        openTasks: 3,
      });
      expect(result).toMatchObject({
        total: 8,
        runsAsJob: false,
        conflicts: [],
      });
      expect(await agentOf('deal', ids.openDeal)).toBe(agentA.profileId);
    });

    it('moves the roots and their open work, keeps history with the old agent, and audits', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const { snapshot } = await preview(admin);
      const response = await admin.post('/api/admin/reassignments/confirm', {
        ...selected(),
        snapshot,
        decisions: [],
      });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        status: 'COMPLETED',
        report: {
          clients: 1,
          owners: 1,
          properties: 1,
          openDeals: 1,
          upcomingViewings: 1,
          openTasks: 3,
          cancelledViewings: 0,
        },
      });
      const db = context.prisma;
      expect(
        (await db.client.findUniqueOrThrow({ where: { id: ids.client } }))
          .assignedAgentId,
      ).toBe(agentB.profileId);
      expect(
        (await db.owner.findUniqueOrThrow({ where: { id: ids.owner } }))
          .assignedAgentId,
      ).toBe(agentB.profileId);
      expect(
        (await db.property.findUniqueOrThrow({ where: { id: ids.property } }))
          .agentId,
      ).toBe(agentB.profileId);
      expect(await agentOf('deal', ids.openDeal)).toBe(agentB.profileId);
      expect(await agentOf('viewing', ids.upcoming)).toBe(agentB.profileId);
      for (const task of [ids.clientTask, ids.dealTask, ids.ownerTask]) {
        expect(await taskHolder(task)).toBe(agentB.userId);
      }
      // History stays: won deal, past viewing, done task, another agent's task.
      expect(await agentOf('deal', ids.wonDeal)).toBe(agentA.profileId);
      expect(await agentOf('viewing', ids.past)).toBe(agentA.profileId);
      expect(await taskHolder(ids.doneTask)).toBe(agentA.userId);
      expect(await taskHolder(ids.otherAgentTask)).toBe(agentC.userId);
      // The untouched client stays too.
      expect(
        (await db.client.findUniqueOrThrow({ where: { id: ids.otherClient } }))
          .assignedAgentId,
      ).toBe(agentA.profileId);
      const actions =
        // Sign-ins are recorded too (audit-log.md §2); only the changes here.
        (
          await db.auditLog.findMany({
            where: {
              actorId: adminId,
              NOT: { action: { startsWith: 'auth.' } },
            },
          })
        )
          .map((l) => l.action)
          .sort();
      expect(actions).toEqual([
        'client.reassigned',
        'owner.reassigned',
        'reassignment.completed',
      ]);
      // notifications.md §2: the new agent and the previous agent, once each.
      const notified = await db.notification.findMany({
        select: { userId: true, type: true, title: true },
      });
      expect(notified).toHaveLength(2);
      expect(notified).toEqual(
        expect.arrayContaining([
          {
            userId: agentB.userId,
            type: 'REASSIGNMENT',
            title: '1 client and 1 owner reassigned to you',
          },
          expect.objectContaining({
            userId: agentA.userId,
            type: 'REASSIGNMENT',
          }),
        ]),
      );
    });

    it('refuses an inactive target, or a record that already belongs to it', async () => {
      await context.prisma.user.update({
        where: { id: agentC.userId },
        data: { status: UserStatus.SUSPENDED },
      });
      const admin = await signIn(ADMIN_EMAIL);
      const suspended = await admin.post('/api/admin/reassignments/preview', {
        ...selected(),
        toAgentId: agentC.userId,
      });
      expect(suspended.body.code).toBe('REASSIGN_INVALID_TARGET');
      const same = await admin.post('/api/admin/reassignments/preview', {
        ...selected(),
        toAgentId: agentA.userId,
      });
      expect(same.body.code).toBe('REASSIGN_INVALID_TARGET');
      expect(same.body.details).toEqual(
        expect.arrayContaining([{ field: 'records', message: 'Owen Owner' }]),
      );
      const missing = await admin.post('/api/admin/reassignments/preview', {
        ...selected(),
        clientIds: ['0190a0b0-0000-7000-8000-000000000000'],
      });
      expect(missing.body.code).toBe('REASSIGN_RECORD_NOT_FOUND');
    });

    it('refuses a stale preview', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const { snapshot } = await preview(admin);
      await context.prisma.client.update({
        where: { id: ids.client },
        data: { notes: 'Changed after the preview' },
      });
      const response = await admin.post('/api/admin/reassignments/confirm', {
        ...selected(),
        snapshot,
        decisions: [],
      });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('REASSIGN_PREVIEW_STALE');
      expect(await agentOf('deal', ids.openDeal)).toBe(agentA.profileId);
    });
  });

  describe('calendar conflicts', () => {
    beforeEach(async () => {
      const upcoming = await context.prisma.viewing.findUniqueOrThrow({
        where: { id: ids.upcoming },
      });
      await context.prisma.viewing.create({
        data: {
          clientId: ids.otherClient,
          propertyId: upcoming.propertyId,
          agentId: agentB.profileId,
          scheduledAt: new Date(upcoming.scheduledAt.getTime() + 10 * 60_000),
          status: ViewingStatus.CONFIRMED,
        },
      });
    });

    it('needs a decision per conflict; CANCEL leaves it cancelled with the old agent', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const result = await preview(admin);
      expect(result.conflicts.map((c) => c.viewingId)).toEqual([ids.upcoming]);
      const undecided = await admin.post('/api/admin/reassignments/confirm', {
        ...selected(),
        snapshot: result.snapshot,
        decisions: [],
      });
      expect(undecided.body.code).toBe('REASSIGN_CONFLICT_DECISION_REQUIRED');
      const done = await admin.post('/api/admin/reassignments/confirm', {
        ...selected(),
        snapshot: result.snapshot,
        decisions: [{ viewingId: ids.upcoming, decision: 'CANCEL' }],
      });
      expect(done.body.report).toMatchObject({
        upcomingViewings: 0,
        cancelledViewings: 1,
      });
      const viewing = await context.prisma.viewing.findUniqueOrThrow({
        where: { id: ids.upcoming },
      });
      expect(viewing).toMatchObject({
        status: 'CANCELLED',
        cancelReason: 'Reassigned',
        agentId: agentA.profileId,
      });
    });

    it('KEEP moves the overlapping viewing as it is', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      const result = await preview(admin);
      await admin.post('/api/admin/reassignments/confirm', {
        ...selected(),
        snapshot: result.snapshot,
        decisions: [{ viewingId: ids.upcoming, decision: 'KEEP' }],
      });
      const viewing = await context.prisma.viewing.findUniqueOrThrow({
        where: { id: ids.upcoming },
      });
      expect(viewing).toMatchObject({
        status: 'REQUESTED',
        agentId: agentB.profileId,
      });
    });
  });

  it('is all-or-nothing: a failure late in the move changes nothing', async () => {
    const admin = await signIn(ADMIN_EMAIL);
    const { snapshot } = await preview(admin);
    // Tasks move last: make that step fail.
    await context.prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION test_block_task_move() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'blocked for the test'; END; $$ LANGUAGE plpgsql;`);
    await context.prisma.$executeRawUnsafe(`
      CREATE TRIGGER test_block_task_move BEFORE UPDATE OF "assignedToId" ON tasks
      FOR EACH ROW EXECUTE FUNCTION test_block_task_move();`);
    try {
      const response = await admin.post('/api/admin/reassignments/confirm', {
        ...selected(),
        snapshot,
        decisions: [],
      });
      expect(response.status).toBe(500);
    } finally {
      await context.prisma.$executeRawUnsafe(
        'DROP TRIGGER test_block_task_move ON tasks',
      );
      await context.prisma.$executeRawUnsafe(
        'DROP FUNCTION test_block_task_move()',
      );
    }
    expect(
      (
        await context.prisma.client.findUniqueOrThrow({
          where: { id: ids.client },
        })
      ).assignedAgentId,
    ).toBe(agentA.profileId);
    expect(await agentOf('deal', ids.openDeal)).toBe(agentA.profileId);
    expect(
      await context.prisma.auditLog.count({
        where: { action: 'reassignment.completed' },
      }),
    ).toBe(0);
  });

  describe('suspended agents', () => {
    it('lists unassigned work, and moves all of it in mode 2', async () => {
      await context.prisma.user.update({
        where: { id: agentA.userId },
        data: { status: UserStatus.SUSPENDED },
      });
      const admin = await signIn(ADMIN_EMAIL);
      const before = await admin.get('/api/admin/reassignments/unassigned');
      expect(before.body.items).toEqual([
        expect.objectContaining({
          id: agentA.userId,
          clients: 2,
          owners: 1,
          properties: 1,
          openDeals: 1,
        }),
      ]);
      const all = {
        mode: 'ALL_FROM_AGENT',
        fromAgentId: agentA.userId,
        toAgentId: agentB.userId,
      };
      const result = await preview(admin, all);
      expect(result.counts.clients).toBe(2);
      const done = await admin.post('/api/admin/reassignments/confirm', {
        ...all,
        snapshot: result.snapshot,
        decisions: [],
      });
      expect(done.status).toBe(200);
      expect(
        (await admin.get('/api/admin/reassignments/unassigned')).body.items,
      ).toEqual([]);
      expect(
        (
          await admin.post('/api/admin/reassignments/preview', {
            ...all,
            toAgentId: agentA.userId,
          })
        ).body.code,
      ).toBe('REASSIGN_INVALID_TARGET');
    });
  });

  describe('large moves', () => {
    it('runs above 500 records as a job, one at a time per agent, idempotent', async () => {
      await context.prisma.task.createMany({
        data: Array.from({ length: 600 }, (_, index) => ({
          title: `Follow-up ${index}`,
          assignedToId: agentA.userId,
          createdById: agentA.userId,
          clientId: ids.otherClient,
        })),
      });
      const admin = await signIn(ADMIN_EMAIL);
      const all = {
        mode: 'ALL_FROM_AGENT',
        fromAgentId: agentA.userId,
        toAgentId: agentB.userId,
      };
      const result = await preview(admin, all);
      expect(result).toMatchObject({ runsAsJob: true });
      expect(result.total).toBeGreaterThan(500);
      const queued = await admin.post('/api/admin/reassignments/confirm', {
        ...all,
        snapshot: result.snapshot,
        decisions: [],
      });
      expect(queued.status).toBe(202);
      expect(queued.body).toMatchObject({ status: 'QUEUED', report: null });
      const jobId = queued.body.jobId as string;
      const again = await admin.post('/api/admin/reassignments/confirm', {
        ...all,
        snapshot: result.snapshot,
        decisions: [],
      });
      expect(again.body.code).toBe('REASSIGN_JOB_RUNNING');
      expect(
        (await admin.get(`/api/admin/reassignments/jobs/${jobId}`)).body,
      ).toMatchObject({
        status: 'QUEUED',
        totalRoots: 3,
        doneRoots: 0,
      });

      const runner = context.app.get(ReassignmentRunner);
      const report = await runner.run(jobId);
      expect(report).toMatchObject({ clients: 2, owners: 1, openTasks: 603 });
      const status = await admin.get(`/api/admin/reassignments/jobs/${jobId}`);
      expect(status.body).toMatchObject({
        status: 'COMPLETED',
        doneRoots: 3,
        report: { openTasks: 603 },
      });
      // Running it again changes nothing and reports the same.
      expect(await runner.run(jobId)).toEqual(report);
      expect(
        await context.prisma.task.count({
          where: { assignedToId: agentB.userId },
        }),
      ).toBe(603);
      expect(
        await context.prisma.auditLog.count({
          where: { action: 'reassignment.completed' },
        }),
      ).toBe(1);
    });
  });
});
