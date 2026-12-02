import {
  ClientStatus,
  OwnerType,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client.js';
import { MessageReminders } from '../src/modules/messages/message-reminders.service.js';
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
const CLIENT_EMAIL = 'clara@example.com';
const OWNER_EMAIL = 'owen@example.com';
const MINUTE_MS = 60_000;
const SOCKET = '/api/socket.io/?EIO=4&transport=polling';
const PACKET_SEPARATOR = '\u001e';

interface Conversation {
  id: string;
  with: { name: string; role: string; recordId: string | null };
  lastMessage: { preview: string | null; sentByMe: boolean } | null;
  unreadCount: number;
  closed: boolean;
}
interface Message {
  id: string;
  body: string | null;
  deleted: boolean;
  sentByMe: boolean;
  canDelete: boolean;
}
interface MessagePage {
  conversation: Conversation;
  items: Message[];
  hasMore: boolean;
  otherReadAt: string | null;
}
interface PortalLogin {
  linked: { id: string; email: string } | null;
  candidate: { id: string; email: string } | null;
  canLink: boolean;
  canUnlink: boolean;
}

describe('Messages (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let clientUserId: string;
  let ownerUserId: string;
  let ids: { client: string; owner: string; unlinkedClient: string };

  beforeAll(async () => {
    context = await createTestApp();
    // A listening server keeps socket sessions alive between requests.
    await context.app.listen(0);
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
    agentA = await createTestAgent(context.prisma, A_EMAIL);
    agentB = await createTestAgent(context.prisma, B_EMAIL);
    clientUserId = await createTestUser(context.prisma, {
      email: CLIENT_EMAIL,
      role: UserRole.CLIENT,
    });
    ownerUserId = await createTestUser(context.prisma, {
      email: OWNER_EMAIL,
      role: UserRole.OWNER,
    });
    const leadSourceId = await testLeadSourceId(context.prisma);
    const client = await context.prisma.client.create({
      data: {
        leadSourceId,
        firstName: 'Clara',
        lastName: 'Lee',
        email: 'CLARA@example.com',
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agentA.profileId,
      },
    });
    const unlinked = await context.prisma.client.create({
      data: {
        leadSourceId,
        firstName: 'No',
        lastName: 'Login',
        phone: '+6590000999',
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agentA.profileId,
      },
    });
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'Owen',
        lastName: 'Ng',
        email: OWNER_EMAIL,
        phone: '+6590000101',
        assignedAgentId: agentA.profileId,
        userId: ownerUserId,
      },
    });
    ids = { client: client.id, owner: owner.id, unlinkedClient: unlinked.id };
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  const linkClient = () =>
    context.prisma.client.update({
      where: { id: ids.client },
      data: { userId: clientUserId },
    });

  async function open(browser: TestBrowser, body: object = {}) {
    const response = await browser.post('/api/conversations', body);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return response.body as Conversation;
  }

  async function send(browser: TestBrowser, id: string, body: string) {
    const response = await browser.post(`/api/conversations/${id}/messages`, {
      body,
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as Message;
  }

  const thread = async (browser: TestBrowser, id: string, query = '') =>
    (await browser.get(`/api/conversations/${id}/messages${query}`).expect(200))
      .body as MessagePage;

  describe('linking a portal login', () => {
    it('lets the record’s agent link the same-email account; an admin unlinks', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const path = `/api/clients/${ids.client}/portal-login`;

      const before = (await a.get(path).expect(200)).body as PortalLogin;
      // Matched without regard to case.
      expect(before).toMatchObject({
        linked: null,
        candidate: { id: clientUserId },
        canLink: true,
        canUnlink: false,
      });
      await b.get(path).expect(404);
      await admin.post(path).expect(403);

      const linked = (await a.post(path).expect(200)).body as PortalLogin;
      expect(linked).toMatchObject({
        linked: { id: clientUserId },
        canLink: false,
      });
      await a.post(path).expect(409);
      await a.delete(path).expect(403);

      const unlinked = (await admin.delete(path).expect(200))
        .body as PortalLogin;
      expect(unlinked.linked).toBeNull();
      const actions = await context.prisma.auditLog.findMany({
        where: { entityId: ids.client },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      });
      expect(actions.map((row) => row.action)).toEqual([
        'client.portal_linked',
        'client.portal_unlinked',
      ]);
    });

    it('offers no account of the wrong role, or one linked elsewhere', async () => {
      const a = await signIn(A_EMAIL);
      // Owen's login is an OWNER account, already linked to his owner record.
      await context.prisma.client.update({
        where: { id: ids.unlinkedClient },
        data: { email: OWNER_EMAIL },
      });
      const state = (
        await a
          .get(`/api/clients/${ids.unlinkedClient}/portal-login`)
          .expect(200)
      ).body as PortalLogin;
      expect(state).toMatchObject({ candidate: null, canLink: false });
      const response = await a.post(
        `/api/clients/${ids.unlinkedClient}/portal-login`,
      );
      expect((response.body as { code: string }).code).toBe(
        'PORTAL_LINK_NO_ACCOUNT',
      );
    });
  });

  describe('conversations', () => {
    it('lets an agent and their client talk, with unread counts and "Seen"', async () => {
      await linkClient();
      const a = await signIn(A_EMAIL);
      const clara = await signIn(CLIENT_EMAIL);

      const started = await open(a, { clientId: ids.client });
      expect(started.with).toEqual({
        name: 'Clara Lee',
        role: 'CLIENT',
        recordId: ids.client,
      });
      // The same conversation, whoever opens it and however often.
      expect((await open(a, { clientId: ids.client })).id).toBe(started.id);
      const hers = await open(clara);
      expect(hers.id).toBe(started.id);
      expect(hers.with).toMatchObject({ role: 'AGENT', recordId: null });

      await send(a, started.id, '  Hi Clara, the viewing is confirmed.  ');
      expect(
        (await clara.get('/api/conversations/unread-count').expect(200)).body,
      ).toEqual({ count: 1 });
      const list = (await clara.get('/api/conversations').expect(200)).body as {
        items: Conversation[];
      };
      expect(list.items[0]).toMatchObject({
        unreadCount: 1,
        lastMessage: {
          preview: 'Hi Clara, the viewing is confirmed.',
          sentByMe: false,
        },
      });

      expect((await thread(a, started.id)).otherReadAt).toBeNull();
      await clara.post(`/api/conversations/${started.id}/read`).expect(204);
      expect(
        (await clara.get('/api/conversations/unread-count').expect(200)).body,
      ).toEqual({ count: 0 });
      expect((await thread(a, started.id)).otherReadAt).not.toBeNull();

      const reply = await send(clara, started.id, 'Thank you!');
      expect(reply).toMatchObject({ sentByMe: true, canDelete: true });
      const page = await thread(a, started.id);
      expect(page.items.map((item) => item.body)).toEqual([
        'Thank you!',
        'Hi Clara, the viewing is confirmed.',
      ]);
      const audit = await context.prisma.auditLog.findMany({
        where: { entityId: started.id },
      });
      expect(audit.map((row) => row.action)).toEqual(['conversation.started']);
      expect(JSON.stringify(audit)).not.toContain('viewing is confirmed');
    });

    it('pages older messages', async () => {
      const a = await signIn(A_EMAIL);
      const owen = await signIn(OWNER_EMAIL);
      const conversation = await open(owen);
      for (const body of ['one', 'two', 'three']) {
        await send(a, conversation.id, body);
      }
      const first = await thread(owen, conversation.id, '?limit=2');
      expect(first.items.map((item) => item.body)).toEqual(['three', 'two']);
      expect(first.hasMore).toBe(true);
      const older = await thread(
        owen,
        conversation.id,
        `?limit=2&before=${first.items[1].id}`,
      );
      expect(older.items.map((item) => item.body)).toEqual(['one']);
      expect(older.hasMore).toBe(false);
    });

    it('needs a linked, active portal login, and the agent’s own record', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const noLogin = await a.post('/api/conversations', {
        clientId: ids.unlinkedClient,
      });
      expect((noLogin.body as { code: string }).code).toBe(
        'CONVERSATION_NO_PORTAL_LOGIN',
      );
      const notMine = await b.post('/api/conversations', {
        ownerId: ids.owner,
      });
      expect(notMine.status).toBe(404);
      await a.post('/api/conversations', {}).expect(400);
      await admin.get('/api/conversations').expect(403);
      await admin
        .post('/api/conversations', { ownerId: ids.owner })
        .expect(403);
    });

    it('follows reassignment and unlinking', async () => {
      await linkClient();
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const clara = await signIn(CLIENT_EMAIL);
      const conversation = await open(a, { clientId: ids.client });
      await send(a, conversation.id, 'From A');

      await context.prisma.client.update({
        where: { id: ids.client },
        data: { assignedAgentId: agentB.profileId },
      });
      await a.get(`/api/conversations/${conversation.id}/messages`).expect(404);
      const moved = await thread(b, conversation.id);
      expect(moved.items.map((item) => item.body)).toEqual(['From A']);
      await send(b, conversation.id, 'From B');

      await context.prisma.client.update({
        where: { id: ids.client },
        data: { userId: null },
      });
      await clara
        .get(`/api/conversations/${conversation.id}/messages`)
        .expect(404);
      // B still sees the history, but the conversation is closed.
      const closed = await thread(b, conversation.id);
      expect(closed.conversation.closed).toBe(true);
      const refused = await b.post(
        `/api/conversations/${conversation.id}/messages`,
        { body: 'Anyone there?' },
      );
      expect((refused.body as { code: string }).code).toBe(
        'CONVERSATION_CLOSED',
      );
    });

    it('closes when the other side is suspended, and rejects bad messages', async () => {
      const owen = await signIn(OWNER_EMAIL);
      const conversation = await open(owen);
      await owen
        .post(`/api/conversations/${conversation.id}/messages`, { body: '  ' })
        .expect(400);
      await owen
        .post(`/api/conversations/${conversation.id}/messages`, {
          body: 'x'.repeat(2001),
        })
        .expect(400);
      await context.prisma.user.update({
        where: { id: agentA.userId },
        data: { status: UserStatus.SUSPENDED },
      });
      const refused = await owen.post(
        `/api/conversations/${conversation.id}/messages`,
        { body: 'Hello?' },
      );
      expect((refused.body as { code: string }).code).toBe(
        'CONVERSATION_CLOSED',
      );
    });
  });

  describe('deleting', () => {
    it('lets the sender delete within 15 minutes; "Message deleted" stays', async () => {
      const a = await signIn(A_EMAIL);
      const owen = await signIn(OWNER_EMAIL);
      const conversation = await open(a, { ownerId: ids.owner });
      const message = await send(a, conversation.id, 'Wrong price, sorry');
      await owen.delete(`/api/messages/${message.id}`).expect(403);
      await a.delete(`/api/messages/${message.id}`).expect(204);
      const page = await thread(owen, conversation.id);
      expect(page.items[0]).toMatchObject({ body: null, deleted: true });
      const list = (await owen.get('/api/conversations').expect(200)).body as {
        items: Conversation[];
      };
      expect(list.items[0].lastMessage!.preview).toBeNull();

      const late = await send(a, conversation.id, 'Too late to take back');
      await context.prisma.message.update({
        where: { id: late.id },
        data: { createdAt: new Date(Date.now() - 16 * MINUTE_MS) },
      });
      const refused = await a.delete(`/api/messages/${late.id}`);
      expect((refused.body as { code: string }).code).toBe(
        'MESSAGE_DELETE_WINDOW_CLOSED',
      );
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'message.deleted' },
      });
      expect(JSON.stringify(audit.changes)).not.toContain('Wrong price');
    });
  });

  describe('reminders and live updates', () => {
    it('reminds once of a message unread for over an hour', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await open(a, { ownerId: ids.owner });
      const message = await send(a, conversation.id, 'Can we talk tomorrow?');
      const reminders = context.app.get(MessageReminders);
      expect(await reminders.run(new Date())).toBe(0);

      await context.prisma.message.update({
        where: { id: message.id },
        data: { createdAt: new Date(Date.now() - 61 * MINUTE_MS) },
      });
      await reminders.run(new Date());
      await reminders.run(new Date());
      const notes = await context.prisma.notification.findMany();
      expect(notes).toHaveLength(1);
      expect(notes[0]).toMatchObject({
        userId: ownerUserId,
        type: 'MESSAGE_RECEIVED',
        link: `/messages?c=${conversation.id}`,
      });
    });

    it('tells the other side’s tab when a message arrives', async () => {
      const a = await signIn(A_EMAIL);
      const owen = await signIn(OWNER_EMAIL);
      const conversation = await open(a, { ownerId: ids.owner });

      const opened = await owen.get(SOCKET);
      const sid = (JSON.parse(opened.text.slice(1)) as { sid: string }).sid;
      const url = `${SOCKET}&sid=${sid}`;
      await owen
        .post(url, '40' as unknown as object)
        .set('content-type', 'text/plain;charset=UTF-8')
        .expect(200);
      expect((await owen.get(url)).text.startsWith('40')).toBe(true);

      const waiting = owen.get(url).then((reply) => reply.text);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await send(a, conversation.id, 'Are you free at 3?');
      expect((await waiting).split(PACKET_SEPARATOR)).toContain(
        '42["messages:changed"]',
      );
    });
  });
});
