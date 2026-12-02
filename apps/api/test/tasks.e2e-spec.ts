import {
  ClientStatus,
  OwnerType,
  PropertyStatus,
  TaskStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
import { todayRange } from '../src/common/time/agency-period.js';
import { AppConfigService } from '../src/config/app-config.service.js';
import { TaskReminders } from '../src/modules/tasks/task-reminders.service.js';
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
const A_EMAIL = 'agent.a@example.com';
const B_EMAIL = 'agent.b@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  dueAt: string | null;
  completedAt: string | null;
  assignedTo: { id: string };
  createdBy: { id: string };
  record: { type: string; id: string; label: string; canOpen: boolean } | null;
  isOverdue: boolean;
  canEdit: boolean;
  canDelete: boolean;
  nextStatuses: TaskStatus[];
}

interface Page {
  items: Task[];
  total: number;
  canAdd: boolean | null;
}

describe('Tasks (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let adminId: string;
  let ids: {
    clientOfA: string;
    clientOfB: string;
    ownerOfA: string;
    listingOfB: string;
  };

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function client(agent: TestAgent, phone: string) {
    const row = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'Clara',
        lastName: phone.slice(-3),
        phone,
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agent.profileId,
      },
    });
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    adminId = await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, A_EMAIL);
    agentB = await createTestAgent(context.prisma, B_EMAIL);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'Owen',
        lastName: 'Ng',
        phone: '+6590000101',
        assignedAgentId: agentA.profileId,
      },
    });
    ids = {
      ownerOfA: owner.id,
      clientOfA: await client(agentA, '+6590000201'),
      clientOfB: await client(agentB, '+6590000202'),
    } as typeof ids;
    const listing = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: agentB.profileId,
        title: 'Shared listing',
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
    ids.listingOfB = listing.id;
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  async function create(browser: TestBrowser, body: object): Promise<Task> {
    const response = await browser.post('/api/tasks', body);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as Task;
  }

  /** Due times that land in each group, whatever the time of day. */
  function dueTimes() {
    const now = Date.now();
    const { timeZone } = context.app.get(AppConfigService).agency;
    const today = todayRange(new Date(now), timeZone);
    const left = today.end.getTime() - now;
    return {
      overdue: new Date(now - HOUR_MS).toISOString(),
      today: new Date(now + Math.min(HOUR_MS, left / 2)).toISOString(),
      upcoming: new Date(today.end.getTime() + DAY_MS).toISOString(),
    };
  }

  const idsOf = (page: Page) => page.items.map((task) => task.id);

  describe('access', () => {
    it('is for staff; admins only read, on record pages', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      await anonymous.get('/api/tasks').expect(401);
      await createTestUser(context.prisma, { email: 'c@example.com' });
      const client = await signIn('c@example.com');
      await client.get('/api/tasks').expect(403);

      const admin = await signIn(ADMIN_EMAIL);
      await admin.get('/api/tasks?view=today').expect(403);
      await admin.post('/api/tasks', { title: 'x' }).expect(403);
    });
  });

  describe('creating', () => {
    it('assigns the task to the agent, links their own record, and audits', async () => {
      const a = await signIn(A_EMAIL);
      const task = await create(a, {
        title: '  Call Clara about the offer ',
        dueAt: dueTimes().today,
        priority: 'HIGH',
        record: { type: 'CLIENT', id: ids.clientOfA },
      });
      expect(task).toMatchObject({
        title: 'Call Clara about the offer',
        status: 'TODO',
        assignedTo: { id: agentA.userId },
        createdBy: { id: agentA.userId },
        record: { type: 'CLIENT', id: ids.clientOfA, canOpen: true },
        canEdit: true,
        canDelete: true,
        nextStatuses: ['IN_PROGRESS', 'DONE', 'CANCELLED'],
      });
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'task.created', entityId: task.id },
      });
      expect(audit.actorId).toBe(agentA.userId);

      const general = await create(a, { title: 'Renew licence' });
      expect(general).toMatchObject({ record: null, dueAt: null });
    });

    it('refuses records the agent does not own, and bad input', async () => {
      const a = await signIn(A_EMAIL);
      // Readable (a shared listing) but not A's: 403.
      await a
        .post('/api/tasks', {
          title: 'x',
          record: { type: 'PROPERTY', id: ids.listingOfB },
        })
        .expect(403);
      for (const record of [
        { type: 'CLIENT', id: ids.clientOfB },
        { type: 'DEAL', id: UNKNOWN_ID },
      ]) {
        const response = await a.post('/api/tasks', { title: 'x', record });
        expect(response.status).toBe(404);
        expect((response.body as { code: string }).code).toBe(
          'TASK_RECORD_NOT_FOUND',
        );
      }
      await a.post('/api/tasks', { title: '   ' }).expect(400);
      await a.post('/api/tasks', { title: 'x'.repeat(201) }).expect(400);
      await a.post('/api/tasks', { title: 'x', dueAt: 'tomorrow' }).expect(400);
      await a
        .post('/api/tasks', { title: 'x', assignedToId: agentB.userId })
        .expect(400);
      expect(await context.prisma.task.count()).toBe(0);
    });
  });

  describe('the tasks page', () => {
    it('groups open tasks by due time and shows recent done ones', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const due = dueTimes();
      const overdue = await create(a, { title: 'Overdue', dueAt: due.overdue });
      const today = await create(a, { title: 'Today', dueAt: due.today });
      const upcoming = await create(a, { title: 'Later', dueAt: due.upcoming });
      const noDate = await create(a, { title: 'Someday' });
      const done = await create(a, { title: 'Finished', dueAt: due.overdue });
      await a
        .post(`/api/tasks/${done.id}/status`, { status: 'DONE' })
        .expect(200);
      await create(b, { title: 'B task', dueAt: due.today });

      const view = async (name: string) =>
        (await a.get(`/api/tasks?view=${name}`).expect(200)).body as Page;
      expect(idsOf(await view('overdue'))).toEqual([overdue.id]);
      expect((await view('overdue')).items[0].isOverdue).toBe(true);
      expect(idsOf(await view('today'))).toEqual([today.id]);
      expect(idsOf(await view('upcoming'))).toEqual([upcoming.id]);
      expect(idsOf(await view('no-date'))).toEqual([noDate.id]);
      expect(idsOf(await view('done'))).toEqual([done.id]);

      // Done more than 30 days ago: off the page.
      await context.prisma.task.update({
        where: { id: done.id },
        data: { completedAt: new Date(Date.now() - 31 * DAY_MS) },
      });
      expect(idsOf(await view('done'))).toEqual([]);
    });

    it('filters by priority, record type and title', async () => {
      const a = await signIn(A_EMAIL);
      const high = await create(a, {
        title: 'Send contract',
        priority: 'HIGH',
      });
      const linked = await create(a, {
        title: 'Visit owner',
        record: { type: 'OWNER', id: ids.ownerOfA },
      });
      const list = async (query: string) =>
        idsOf(
          (await a.get(`/api/tasks?view=no-date&${query}`).expect(200))
            .body as Page,
        );
      expect(await list('priority=HIGH')).toEqual([high.id]);
      expect(await list('recordType=OWNER')).toEqual([linked.id]);
      expect(await list('search=CONTRACT')).toEqual([high.id]);
      expect(await list('search=%25')).toEqual([]);
    });

    it('lists tasks an admin created for the agent too', async () => {
      const a = await signIn(A_EMAIL);
      const byAdmin = await context.prisma.task.create({
        data: {
          title: 'From the office',
          assignedToId: agentA.userId,
          createdById: adminId,
        },
      });
      const page = (await a.get('/api/tasks?view=no-date').expect(200))
        .body as Page;
      expect(page.items).toHaveLength(1);
      expect(page.items[0]).toMatchObject({
        id: byAdmin.id,
        canEdit: true,
        canDelete: false,
      });
      // Not the creator: cancel instead of delete.
      await a.delete(`/api/tasks/${byAdmin.id}`).expect(403);
      await a
        .post(`/api/tasks/${byAdmin.id}/status`, { status: 'CANCELLED' })
        .expect(200);
    });
  });

  describe('changing', () => {
    it('moves status as tasks.md §2 says, recording completion', async () => {
      const a = await signIn(A_EMAIL);
      const task = await create(a, { title: 'Follow up' });
      const move = (status: string) =>
        a.post(`/api/tasks/${task.id}/status`, { status });
      const done = (await move('DONE').expect(200)).body as Task;
      expect(done.completedAt).not.toBeNull();
      expect(done.nextStatuses).toEqual(['TODO']);
      const wrong = await move('CANCELLED');
      expect(wrong.status).toBe(409);
      expect((wrong.body as { code: string }).code).toBe(
        'TASK_INVALID_STATUS_TRANSITION',
      );
      const reopened = (await move('TODO').expect(200)).body as Task;
      expect(reopened.completedAt).toBeNull();
      await move('IN_PROGRESS').expect(200);
      await move('CANCELLED').expect(200);

      const actions = await context.prisma.auditLog.findMany({
        where: { entityId: task.id, action: 'task.status_changed' },
        orderBy: { createdAt: 'asc' },
      });
      expect(actions.map((row) => row.changes)).toEqual([
        { before: { status: 'TODO' }, after: { status: 'DONE' } },
        { before: { status: 'DONE' }, after: { status: 'TODO' } },
        { before: { status: 'TODO' }, after: { status: 'IN_PROGRESS' } },
        { before: { status: 'IN_PROGRESS' }, after: { status: 'CANCELLED' } },
      ]);
    });

    it('edits only what is sent, and relinks to own records only', async () => {
      const a = await signIn(A_EMAIL);
      const task = await create(a, {
        title: 'Call',
        description: 'About the price',
        dueAt: dueTimes().upcoming,
        record: { type: 'CLIENT', id: ids.clientOfA },
      });
      const edited = (
        await a
          .patch(`/api/tasks/${task.id}`, {
            title: 'Call back',
            dueAt: null,
            record: { type: 'OWNER', id: ids.ownerOfA },
          })
          .expect(200)
      ).body as Task & { description: string | null };
      expect(edited).toMatchObject({
        title: 'Call back',
        description: 'About the price',
        dueAt: null,
        record: { type: 'OWNER', id: ids.ownerOfA },
      });
      const general = (
        await a.patch(`/api/tasks/${task.id}`, { record: null }).expect(200)
      ).body as Task;
      expect(general.record).toBeNull();
      await a
        .patch(`/api/tasks/${task.id}`, {
          record: { type: 'CLIENT', id: ids.clientOfB },
        })
        .expect(404);
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'task.updated', entityId: task.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(audit.changes).toMatchObject({
        before: { title: 'Call', recordType: 'CLIENT' },
        after: { title: 'Call back', dueAt: null, recordType: 'OWNER' },
      });
    });

    it('hides other agents’ tasks, and lets the creator delete', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const task = await create(a, { title: 'Mine' });
      await b.patch(`/api/tasks/${task.id}`, { title: 'x' }).expect(404);
      await b
        .post(`/api/tasks/${task.id}/status`, { status: 'DONE' })
        .expect(404);
      await b.delete(`/api/tasks/${task.id}`).expect(404);

      await a.delete(`/api/tasks/${task.id}`).expect(204);
      expect(await context.prisma.task.count()).toBe(0);
      await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'task.deleted', entityId: task.id },
      });
    });
  });

  describe('record pages', () => {
    it('lists a record’s tasks: the agent writes, the admin reads', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const open = await create(a, {
        title: 'Open',
        record: { type: 'CLIENT', id: ids.clientOfA },
      });
      const closed = await create(a, {
        title: 'Closed',
        record: { type: 'CLIENT', id: ids.clientOfA },
      });
      await a
        .post(`/api/tasks/${closed.id}/status`, { status: 'DONE' })
        .expect(200);
      const path = `/api/tasks?recordType=CLIENT&recordId=${ids.clientOfA}`;

      const mine = (await a.get(path).expect(200)).body as Page;
      expect(idsOf(mine)).toEqual([open.id]);
      expect(mine.canAdd).toBe(true);
      const all = (await a.get(`${path}&includeClosed=true`).expect(200))
        .body as Page;
      expect(idsOf(all)).toEqual([open.id, closed.id]);

      const read = (await admin.get(path).expect(200)).body as Page;
      expect(read.canAdd).toBe(false);
      expect(read.items[0]).toMatchObject({ canEdit: false, nextStatuses: [] });

      await b.get(path).expect(404);
      const shared = (
        await a
          .get(`/api/tasks?recordType=PROPERTY&recordId=${ids.listingOfB}`)
          .expect(200)
      ).body as Page;
      expect(shared).toMatchObject({ total: 0, canAdd: false });
    });

    it('cancels open tasks when their record is deleted', async () => {
      const a = await signIn(A_EMAIL);
      const open = await create(a, {
        title: 'Open',
        record: { type: 'CLIENT', id: ids.clientOfA },
      });
      const done = await create(a, {
        title: 'Done',
        record: { type: 'CLIENT', id: ids.clientOfA },
      });
      await a
        .post(`/api/tasks/${done.id}/status`, { status: 'DONE' })
        .expect(200);
      await a.delete(`/api/clients/${ids.clientOfA}`).expect(204);
      const rows = await context.prisma.task.findMany({
        select: { id: true, status: true },
      });
      expect(new Map(rows.map((row) => [row.id, row.status]))).toEqual(
        new Map([
          [open.id, TaskStatus.CANCELLED],
          [done.id, TaskStatus.DONE],
        ]),
      );
      const page = (await a.get('/api/tasks?view=done').expect(200))
        .body as Page;
      const cancelled = page.items.find((task) => task.id === open.id)!;
      expect(cancelled.record).toMatchObject({ canOpen: false });
    });
  });

  describe('reminders', () => {
    it('notifies each agent with due or overdue tasks once a day', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const due = dueTimes();
      await create(a, { title: 'Late', dueAt: due.overdue });
      await create(a, { title: 'Today 1', dueAt: due.today });
      await create(a, { title: 'Today 2', dueAt: due.today });
      await create(b, { title: 'Later', dueAt: due.upcoming });

      const reminders = context.app.get(TaskReminders);
      expect(await reminders.run(new Date())).toBe(1);
      await reminders.run(new Date());
      const rows = await context.prisma.notification.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        userId: agentA.userId,
        type: 'TASK_DUE',
        link: '/tasks',
      });
      // "Late" was due an hour ago: today, or before today near midnight.
      expect(rows[0].title).toMatch(
        /^You have (3 tasks due today|2 tasks due today, 1 overdue)$/,
      );
    });
  });

  describe('dashboard', () => {
    it('shows open tasks due today, and drops them once done', async () => {
      const a = await signIn(A_EMAIL);
      const task = await create(a, { title: 'Today', dueAt: dueTimes().today });
      const before = (await a.get('/api/agent/dashboard/tasks/due').expect(200))
        .body as { items: { id: string }[] };
      expect(before.items.map((item) => item.id)).toEqual([task.id]);
      await a
        .post(`/api/tasks/${task.id}/status`, { status: 'DONE' })
        .expect(200);
      const after = (await a.get('/api/agent/dashboard/tasks/due').expect(200))
        .body as { items: unknown[] };
      expect(after.items).toEqual([]);
    });
  });
});
