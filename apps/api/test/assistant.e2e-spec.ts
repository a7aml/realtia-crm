import {
  AiFailure,
  AiService,
  AiServiceError,
  type AiTurnRequest,
  type AiTurnResult,
} from '../src/common/ai/ai.service.js';
import {
  AssistantRole,
  AuditSource,
  ClientStatus,
  OwnerType,
  PropertyStatus,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client.js';
import { toLocalDateTime } from '../src/common/time/local-date-time.js';
import { MESSAGES_PER_MINUTE } from '../src/modules/assistant/assistant.types.js';
import { AssistantRepository } from '../src/modules/assistant/assistant.repository.js';
import { AssistantRetention } from '../src/modules/assistant/assistant-retention.service.js';
import { AssistantTurnRunner } from '../src/modules/assistant/turn/assistant-turn.runner.js';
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

const A_EMAIL = 'agent.a@example.com';
const B_EMAIL = 'agent.b@example.com';
const ADMIN_EMAIL = 'admin@example.com';
const CLIENT_EMAIL = 'portal.client@example.com';
const BASE = '/api/assistant/conversations';

interface Conversation {
  id: string;
  title: string;
  isAnswering: boolean;
}

interface Detail extends Conversation {
  messages: {
    kind: 'agent' | 'assistant' | 'action' | 'confirm';
    text: string | null;
    action: {
      tool: string;
      ok: boolean;
      error: string | null;
      record: { type: string; id: string } | null;
    } | null;
    confirm: {
      actionId: string;
      tool: string;
      summary: Record<string, unknown>;
      isPending: boolean;
    } | null;
  }[];
}

/** Plays back scripted answers and keeps what the API sent. */
class FakeAi extends AiService {
  answers: (AiTurnResult | Error)[] = [];
  requests: AiTurnRequest[] = [];

  turn(request: AiTurnRequest): Promise<AiTurnResult> {
    this.requests.push(structuredClone(request));
    const next = this.answers.shift() ?? { type: 'reply', text: 'Done.' };
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  }

  transcript: string | Error = 'Book John tomorrow at 3pm';
  clips: Buffer[] = [];

  transcribe(audio: Buffer): Promise<string> {
    this.clips.push(audio);
    return this.transcript instanceof Error
      ? Promise.reject(this.transcript)
      : Promise.resolve(this.transcript);
  }
}

const call = (
  name: string,
  args: Record<string, unknown> = {},
): AiTurnResult => ({
  type: 'tool_calls',
  calls: [{ id: `call_${name}`, name, arguments: args }],
});

describe('Assistant (e2e)', () => {
  let context: TestContext;
  const ai = new FakeAi();
  let agentA: TestAgent;
  let agentB: TestAgent;

  beforeAll(async () => {
    context = await createTestApp([{ token: AiService, value: ai }]);
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetState(context);
    ai.answers = [];
    ai.requests = [];
    ai.clips = [];
    ai.transcript = 'Book John tomorrow at 3pm';
    agentA = await createTestAgent(context.prisma, A_EMAIL);
    agentB = await createTestAgent(context.prisma, B_EMAIL);
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    await createTestUser(context.prisma, {
      email: CLIENT_EMAIL,
      role: UserRole.CLIENT,
    });
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  async function start(browser: TestBrowser, content: string) {
    const response = await browser.post(BASE, { content });
    expect(response.status, JSON.stringify(response.body)).toBe(202);
    return response.body as Conversation;
  }

  const runTurn = (conversationId: string, userId: string) =>
    context.app.get(AssistantTurnRunner).run({
      conversationId,
      userId,
      ipAddress: '127.0.0.1',
      meta: { correlationId: 'req-e2e' },
    });

  async function detail(browser: TestBrowser, id: string): Promise<Detail> {
    const response = await browser.get(`${BASE}/${id}`);
    expect(response.status).toBe(200);
    return response.body as Detail;
  }

  async function clientOf(agent: TestAgent, firstName: string) {
    const row = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName,
        lastName: 'Tan',
        phone: `+65900${Math.floor(10_000 + Math.random() * 89_999)}`,
        email: `${firstName.toLowerCase()}@example.com`,
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agent.profileId,
      },
    });
    return row.id;
  }

  describe('access (ai-assistant.md §1)', () => {
    it('is for agents only', async () => {
      for (const email of [ADMIN_EMAIL, CLIENT_EMAIL]) {
        const browser = await signIn(email);
        expect((await browser.get(BASE)).status).toBe(403);
        expect((await browser.post(BASE, { content: 'Hi' })).status).toBe(403);
      }
    });

    it("hides another agent's conversation", async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'What is on today?');
      const b = await signIn(B_EMAIL);
      expect((await b.get(`${BASE}/${conversation.id}`)).status).toBe(404);
      const sent = await b.post(`${BASE}/${conversation.id}/messages`, {
        content: 'Hi',
      });
      expect(sent.status).toBe(404);
      expect(((await b.get(BASE)).body as { total: number }).total).toBe(0);
    });

    it('validates the message', async () => {
      const a = await signIn(A_EMAIL);
      for (const body of [
        { content: '' },
        { content: 'x'.repeat(1_001) },
        { content: 'Hi', role: 'system' },
      ]) {
        expect((await a.post(BASE, body)).status).toBe(400);
      }
    });
  });

  describe('turns', () => {
    it('answers with a tool step and a reply, then frees the conversation', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'What is on today?');
      expect(conversation.isAnswering).toBe(true);
      const busy = await a.post(`${BASE}/${conversation.id}/messages`, {
        content: 'And tomorrow?',
      });
      expect(busy.status).toBe(409);
      expect(busy.body.code).toBe('ASSISTANT_TURN_IN_PROGRESS');

      ai.answers = [
        call('get_my_day'),
        { type: 'reply', text: 'A quiet day.' },
      ];
      await runTurn(conversation.id, agentA.userId);

      const shown = await detail(a, conversation.id);
      expect(shown.isAnswering).toBe(false);
      expect(shown.messages.map((message) => message.kind)).toEqual([
        'agent',
        'action',
        'assistant',
      ]);
      expect(shown.messages[1].action).toEqual({
        tool: 'get_my_day',
        ok: true,
        error: null,
        record: null,
      });
      expect(shown.messages[2].text).toBe('A quiet day.');
      // The second request carried the tool result back to the model.
      expect(ai.requests[1].messages.at(-1)).toMatchObject({
        role: 'tool',
        tool_call_id: 'call_get_my_day',
      });
      expect(ai.requests[0].tools.map((tool) => tool.name)).toEqual([
        'get_my_day',
        'find_records',
        'book_viewing',
        'create_task',
        'log_note',
        'change_deal_stage',
      ]);
    });

    it("finds only the agent's own records, without contact details", async () => {
      await clientOf(agentA, 'Mei');
      await clientOf(agentB, 'Meiling');
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Find Mei');
      ai.answers = [call('find_records', { query: 'Mei', record_type: 'any' })];
      await runTurn(conversation.id, agentA.userId);

      const result = JSON.parse(
        ai.requests[1].messages.at(-1)?.content ?? '{}',
      ) as { clients: Record<string, unknown>[] };
      expect(result.clients.map((hit) => hit.name)).toEqual(['Mei Tan']);
      expect(JSON.stringify(result)).not.toMatch(/@example\.com|\+65/);
    });

    it('refuses an id no lookup returned, and invalid arguments', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Find someone');
      ai.answers = [
        call('find_records', { query: 'x', record_type: 'any' }),
        call('find_records', { query: 'Mei', record_type: 'all', extra: 1 }),
        call('delete_everything'),
      ];
      await runTurn(conversation.id, agentA.userId);
      const actions = (await detail(a, conversation.id)).messages.filter(
        (message) => message.kind === 'action',
      );
      expect(actions.map((message) => message.action?.ok)).toEqual([
        false,
        false,
        false,
      ]);
    });

    it('says the assistant is unavailable when the AI service fails', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Hi');
      ai.answers = [new AiServiceError(AiFailure.UNAVAILABLE)];
      await runTurn(conversation.id, agentA.userId);
      const shown = await detail(a, conversation.id);
      expect(shown.messages.at(-1)?.text).toBe(
        'Assistant unavailable, try again.',
      );
      expect(shown.isAnswering).toBe(false);
    });

    it('stops after six tool steps', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Loop');
      ai.answers = Array.from({ length: 7 }, () => call('get_my_day'));
      await runTurn(conversation.id, agentA.userId);
      expect(ai.requests).toHaveLength(6);
      const shown = await detail(a, conversation.id);
      expect(shown.messages.at(-1)?.text).toMatch(/^I stopped here/);
    });

    it('skips the turn of an agent who was suspended meanwhile', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Hi');
      await context.prisma.user.update({
        where: { id: agentA.userId },
        data: { status: UserStatus.SUSPENDED },
      });
      await runTurn(conversation.id, agentA.userId);
      expect(ai.requests).toHaveLength(0);
      const steps = await context.prisma.assistantMessage.count({
        where: { conversationId: conversation.id },
      });
      expect(steps).toBe(1);
    });
  });

  describe('write tools (ai-assistant.md §2)', () => {
    const ZONE = 'Asia/Singapore';
    const DAY_MS = 86_400_000;
    let ownerId: string;
    let listingId: string;
    let clientId: string;

    beforeEach(async () => {
      const owner = await context.prisma.owner.create({
        data: {
          type: OwnerType.BOTH,
          firstName: 'Owen',
          lastName: 'Lim',
          phone: '+6590000101',
          assignedAgentId: agentA.profileId,
        },
      });
      ownerId = owner.id;
      const listing = await context.prisma.property.create({
        data: {
          ownerId,
          agentId: agentA.profileId,
          title: 'Bukit Timah condo',
          listingType: 'SALE',
          propertyType: 'CONDO',
          status: PropertyStatus.AVAILABLE,
          price: '1500000',
          currency: 'SGD',
          addressLine: '1 Road',
          city: 'Singapore',
          district: 'Bukit Timah',
          country: 'SG',
        },
      });
      listingId = listing.id;
      clientId = await clientOf(agentA, 'John');
    });

    /** A lookup step, so the ids count as seen in the conversation. */
    const lookupThen = (...steps: AiTurnResult[]): AiTurnResult[] => [
      call('find_records', { query: 'Tan', record_type: 'any' }),
      call('find_records', { query: 'Bukit', record_type: 'property' }),
      call('find_records', { query: 'Lim', record_type: 'owner' }),
      ...steps,
    ];

    const tomorrowAt3 = () => {
      const tomorrow = toLocalDateTime(new Date(Date.now() + DAY_MS), ZONE);
      return `${tomorrow.slice(0, 10)}T15:00`;
    };

    async function lastAction(browser: TestBrowser, id: string) {
      const actions = (await detail(browser, id)).messages.filter(
        (message) => message.kind === 'action',
      );
      return actions.at(-1)?.action;
    }

    it('books a viewing in agency time, audited as done via the assistant', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(
        a,
        'Book John at Bukit Timah tomorrow 3pm',
      );
      const startLocal = tomorrowAt3();
      ai.answers = lookupThen(
        call('book_viewing', {
          client_id: clientId,
          property_id: listingId,
          start_local: startLocal,
          duration_minutes: null,
          notes: null,
        }),
      );
      await runTurn(conversation.id, agentA.userId);

      const viewing = await context.prisma.viewing.findFirstOrThrow({
        where: { clientId },
      });
      expect(await lastAction(a, conversation.id)).toEqual({
        tool: 'book_viewing',
        ok: true,
        error: null,
        record: { type: 'viewing', id: viewing.id },
      });
      expect(toLocalDateTime(viewing.scheduledAt, ZONE)).toBe(startLocal);
      expect(viewing.durationMinutes).toBe(30);
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'viewing.created', entityId: viewing.id },
      });
      expect(audit).toMatchObject({
        actorId: agentA.userId,
        source: AuditSource.AI_ASSISTANT,
        requestId: 'req-e2e',
      });
    });

    it("leaves the module's refusals to the module: overlaps and past times", async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Book twice');
      const book = (startLocal: string) =>
        call('book_viewing', {
          client_id: clientId,
          property_id: listingId,
          start_local: startLocal,
          duration_minutes: 60,
          notes: null,
        });
      ai.answers = lookupThen(
        book(tomorrowAt3()),
        book(tomorrowAt3()),
        book('2020-01-01T10:00'),
      );
      await runTurn(conversation.id, agentA.userId);
      const actions = (await detail(a, conversation.id)).messages
        .filter((message) => message.kind === 'action')
        .slice(-3)
        .map((message) => message.action?.ok);
      expect(actions).toEqual([true, false, false]);
      expect(await context.prisma.viewing.count()).toBe(1);
    });

    it("cannot act on another agent's record even if its id was seen", async () => {
      const othersClient = await clientOf(agentB, 'Zara');
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Book Zara');
      // As if a tool had returned the id: the module still checks access.
      await context.prisma.assistantMessage.create({
        data: {
          conversationId: conversation.id,
          role: AssistantRole.TOOL,
          toolCallId: 'planted',
          toolResult: {},
          referencedIds: [othersClient],
        },
      });
      ai.answers = lookupThen(
        call('book_viewing', {
          client_id: othersClient,
          property_id: listingId,
          start_local: tomorrowAt3(),
          duration_minutes: null,
          notes: null,
        }),
      );
      await runTurn(conversation.id, agentA.userId);
      expect((await lastAction(a, conversation.id))?.ok).toBe(false);
      expect(await context.prisma.viewing.count()).toBe(0);
    });

    it('creates a linked task and logs a note on an owner', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Task and note');
      ai.answers = lookupThen(
        call('create_task', {
          title: 'Call John about financing',
          due_local: tomorrowAt3(),
          priority: 'HIGH',
          record_type: 'client',
          record_id: clientId,
        }),
        call('log_note', {
          record_type: 'owner',
          record_id: ownerId,
          body: 'Will lower the price by 5%',
        }),
      );
      await runTurn(conversation.id, agentA.userId);

      const task = await context.prisma.task.findFirstOrThrow();
      expect(task).toMatchObject({
        title: 'Call John about financing',
        priority: 'HIGH',
        clientId,
        assignedToId: agentA.userId,
      });
      const note = await context.prisma.activity.findFirstOrThrow();
      expect(note).toMatchObject({ type: 'NOTE', ownerId });
      const sources = await context.prisma.auditLog.findMany({
        where: { action: { in: ['task.created', 'activity.created'] } },
        select: { source: true },
      });
      expect(sources).toEqual([
        { source: AuditSource.AI_ASSISTANT },
        { source: AuditSource.AI_ASSISTANT },
      ]);
    });

    it('refuses a half link and an impossible date', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Bad task');
      ai.answers = lookupThen(
        call('create_task', {
          title: 'x',
          due_local: null,
          priority: null,
          record_type: 'client',
          record_id: null,
        }),
        call('create_task', {
          title: 'x',
          due_local: '2026-02-30T10:00',
          priority: null,
          record_type: null,
          record_id: null,
        }),
      );
      await runTurn(conversation.id, agentA.userId);
      expect(await context.prisma.task.count()).toBe(0);
    });

    describe('confirm (ai-assistant.md §4)', () => {
      let dealId: string;

      beforeEach(async () => {
        const deal = await context.prisma.deal.create({
          data: {
            clientId,
            propertyId: listingId,
            agentId: agentA.profileId,
            dealType: 'SALE',
            currency: 'SGD',
          },
        });
        dealId = deal.id;
      });

      /** Runs a turn that ends on a change_deal_stage card. */
      async function cardFor(browser: TestBrowser) {
        const conversation = await start(browser, 'John lost the deal, price');
        ai.answers = [
          call('find_records', { query: 'John', record_type: 'deal' }),
          call('change_deal_stage', {
            deal_id: dealId,
            to_stage: 'LOST',
            note: null,
            lost_reason: 'PRICE',
          }),
        ];
        await runTurn(conversation.id, agentA.userId);
        const card = (await detail(browser, conversation.id)).messages.find(
          (message) => message.kind === 'confirm',
        )?.confirm;
        expect(card).toBeDefined();
        return { conversationId: conversation.id, card: card! };
      }

      const stage = async () =>
        (await context.prisma.deal.findUniqueOrThrow({ where: { id: dealId } }))
          .stage;

      it('waits for Confirm, then runs once, audited as done via the assistant', async () => {
        const a = await signIn(A_EMAIL);
        const { conversationId, card } = await cardFor(a);
        expect(card).toMatchObject({
          tool: 'change_deal_stage',
          isPending: true,
          summary: { from: 'NEW', to: 'LOST', lost_reason: 'PRICE' },
        });
        // The turn stopped at the card: nothing changed, no reply asked for.
        expect(ai.requests).toHaveLength(2);
        expect(await stage()).toBe('NEW');

        const confirmed = await a.post(
          `/api/assistant/actions/${card.actionId}/confirm`,
          {},
        );
        expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
        expect(await stage()).toBe('LOST');
        const audit = await context.prisma.auditLog.findFirstOrThrow({
          where: { action: 'deal.lost', entityId: dealId },
        });
        expect(audit.source).toBe(AuditSource.AI_ASSISTANT);

        const body = confirmed.body as Detail;
        expect(
          body.messages.find((m) => m.kind === 'confirm')?.confirm,
        ).toMatchObject({ isPending: false });
        expect(body.messages.at(-1)).toMatchObject({
          kind: 'action',
          action: { tool: 'change_deal_stage', ok: true },
        });

        const again = await a.post(
          `/api/assistant/actions/${card.actionId}/confirm`,
          {},
        );
        expect(again.status).toBe(404);
        expect(again.body.code).toBe('ASSISTANT_ACTION_NOT_FOUND');
        const audits = await context.prisma.auditLog.count({
          where: { action: 'deal.lost', entityId: dealId },
        });
        expect(audits).toBe(1);
        expect((await detail(a, conversationId)).messages.at(-1)?.kind).toBe(
          'action',
        );
      });

      it('cannot be confirmed by another agent or an admin', async () => {
        const { card } = await cardFor(await signIn(A_EMAIL));
        const path = `/api/assistant/actions/${card.actionId}/confirm`;
        const b = await (await signIn(B_EMAIL)).post(path, {});
        expect(b.status).toBe(404);
        const admin = await (await signIn(ADMIN_EMAIL)).post(path, {});
        expect(admin.status).toBe(403);
        expect(await stage()).toBe('NEW');
      });

      it('cancel changes nothing and ends the card', async () => {
        const a = await signIn(A_EMAIL);
        const { card } = await cardFor(a);
        const cancelled = await a.post(
          `/api/assistant/actions/${card.actionId}/cancel`,
          {},
        );
        expect(cancelled.status).toBe(200);
        expect((cancelled.body as Detail).messages.at(-1)).toMatchObject({
          kind: 'action',
          text: 'Cancelled. Nothing was changed.',
        });
        const late = await a.post(
          `/api/assistant/actions/${card.actionId}/confirm`,
          {},
        );
        expect(late.status).toBe(404);
        expect(await stage()).toBe('NEW');
      });

      it('refuses the change if the deal moved after the card was shown', async () => {
        const a = await signIn(A_EMAIL);
        const { card } = await cardFor(a);
        await context.prisma.deal.update({
          where: { id: dealId },
          data: { version: { increment: 1 } },
        });
        const confirmed = await a.post(
          `/api/assistant/actions/${card.actionId}/confirm`,
          {},
        );
        expect(confirmed.status).toBe(200);
        expect(
          (confirmed.body as Detail).messages.at(-1)?.action,
        ).toMatchObject({ ok: false });
        expect(await stage()).toBe('NEW');
      });

      it('a malformed or unknown action id is refused', async () => {
        const a = await signIn(A_EMAIL);
        expect(
          (await a.post('/api/assistant/actions/nope/confirm', {})).status,
        ).toBe(400);
        const unknown = await a.post(
          '/api/assistant/actions/7d3f3c2e-9b1a-4c55-8f6e-2a4b5c6d7e8f/confirm',
          {},
        );
        expect(unknown.status).toBe(404);
      });
    });
  });

  describe('admin read (ai-assistant.md §6)', () => {
    const adminBase = (agentId: string) =>
      `/api/admin/agents/${agentId}/assistant-conversations`;

    it('lets an admin read an agent’s conversations, auditing each opening', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'What is my day?');
      ai.answers = [call('get_my_day'), { type: 'reply', text: 'All clear.' }];
      await runTurn(conversation.id, agentA.userId);

      const admin = await signIn(ADMIN_EMAIL);
      const list = await admin.get(adminBase(agentA.userId));
      expect(list.status).toBe(200);
      expect(list.body).toMatchObject({
        total: 1,
        items: [{ id: conversation.id, title: 'What is my day?' }],
      });
      expect(
        await context.prisma.auditLog.count({
          where: { action: 'assistant_conversation.viewed' },
        }),
      ).toBe(0);

      const opened = await admin.get(
        `${adminBase(agentA.userId)}/${conversation.id}`,
      );
      expect(opened.status).toBe(200);
      expect((opened.body as Detail).messages.map((m) => m.kind)).toEqual([
        'agent',
        'action',
        'assistant',
      ]);
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'assistant_conversation.viewed' },
      });
      expect(audit).toMatchObject({
        entityType: 'AssistantConversation',
        entityId: conversation.id,
        source: AuditSource.USER,
      });

      // Read only: there is nothing to write on this path.
      const write = await admin.post(adminBase(agentA.userId), {
        content: 'Hi',
      });
      expect(write.status).toBe(404);
    });

    it('answers 404 for a conversation under the wrong agent, and is admin only', async () => {
      const a = await signIn(A_EMAIL);
      const conversation = await start(a, 'Hi');
      const admin = await signIn(ADMIN_EMAIL);
      const wrong = await admin.get(
        `${adminBase(agentB.userId)}/${conversation.id}`,
      );
      expect(wrong.status).toBe(404);
      const notAgent = await admin.get(
        adminBase('0190a0b0-0000-7000-8000-000000000999'),
      );
      expect(notAgent.status).toBe(404);
      expect((await a.get(adminBase(agentA.userId))).status).toBe(403);
    });
  });

  it('deletes steps after 30 days, then conversations left empty', async () => {
    const a = await signIn(A_EMAIL);
    const old = await start(a, 'Old one');
    const mixed = await start(a, 'Mixed one');
    const DAY = 86_400_000;
    const longAgo = new Date(Date.now() - 31 * DAY);
    await context.prisma.assistantMessage.updateMany({
      where: { conversationId: old.id },
      data: { createdAt: longAgo },
    });
    await context.prisma.assistantConversation.update({
      where: { id: old.id },
      data: { updatedAt: longAgo },
    });
    await context.prisma.assistantMessage.create({
      data: {
        conversationId: mixed.id,
        role: 'ASSISTANT',
        content: 'Old reply',
        createdAt: longAgo,
      },
    });

    const retention = new AssistantRetention(
      context.app.get(AssistantRepository),
    );
    expect(await retention.run(new Date())).toEqual({
      messages: 2,
      conversations: 1,
    });
    const left = await context.prisma.assistantConversation.findMany({
      include: { messages: true },
    });
    expect(left).toHaveLength(1);
    expect(left[0].id).toBe(mixed.id);
    expect(left[0].messages.map((m) => m.content)).toEqual(['Mixed one']);
    expect(await retention.run(new Date())).toEqual({
      messages: 0,
      conversations: 0,
    });
  });

  describe('voice (ai-assistant.md §5)', () => {
    const VOICE = '/api/assistant/transcriptions';
    const WEBM = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.alloc(64),
    ]);

    it('turns a clip into text for the input box, sending nothing', async () => {
      const a = await signIn(A_EMAIL);
      const response = await a.upload(VOICE, 'audio', WEBM, 'clip.webm');
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(response.body).toEqual({ text: 'Book John tomorrow at 3pm' });
      expect(ai.clips).toHaveLength(1);
      expect(ai.clips[0].equals(WEBM)).toBe(true);
      // Nothing was started or sent: voice only fills the input box.
      expect(await context.prisma.assistantConversation.count()).toBe(0);
    });

    it('checks the clip itself, not its name', async () => {
      const a = await signIn(A_EMAIL);
      const fake = await a.upload(
        VOICE,
        'audio',
        Buffer.from('%PDF-1.7 not audio'),
        'clip.webm',
      );
      expect(fake.status).toBe(415);
      expect(fake.body.code).toBe('ASSISTANT_AUDIO_UNSUPPORTED');
      const tooBig = await a.upload(
        VOICE,
        'audio',
        Buffer.concat([WEBM, Buffer.alloc(5 * 1024 * 1024)]),
        'clip.webm',
      );
      expect(tooBig.status).toBe(413);
      expect(tooBig.body.code).toBe('ASSISTANT_AUDIO_TOO_LARGE');
      const missing = await a.post(VOICE, {});
      expect(missing.status).toBe(400);
      expect(ai.clips).toHaveLength(0);
    });

    it('says voice is unavailable when the AI service fails', async () => {
      ai.transcript = new AiServiceError(AiFailure.UNAVAILABLE);
      const a = await signIn(A_EMAIL);
      const response = await a.upload(VOICE, 'audio', WEBM, 'clip.webm');
      expect(response.status).toBe(503);
      expect(response.body.code).toBe('ASSISTANT_VOICE_UNAVAILABLE');
    });

    it('is for agents only', async () => {
      const admin = await signIn(ADMIN_EMAIL);
      expect(
        (await admin.upload(VOICE, 'audio', WEBM, 'clip.webm')).status,
      ).toBe(403);
    });
  });

  it('suggests close spellings by name only, and never other agents’ names', async () => {
    await clientOf(agentA, 'John');
    await clientOf(agentB, 'Johnny');
    const a = await signIn(A_EMAIL);
    const conversation = await start(a, 'Note on Jon Tan: wants a pool');
    ai.answers = [
      call('find_records', { query: 'Jon Tan', record_type: 'client' }),
      { type: 'reply', text: 'Did you mean John Tan?' },
    ];
    await runTurn(conversation.id, agentA.userId);

    const toolMessage = ai.requests[1].messages.find(
      (message) => message.role === 'tool',
    );
    const result = JSON.parse((toolMessage as { content: string }).content) as {
      clients: unknown[];
      close_matches: { name: string }[];
    };
    expect(result.clients).toEqual([]);
    expect(result.close_matches).toEqual([
      { type: 'client', name: 'John Tan' },
    ]);
    // No id: nothing can be done with a close match until it is confirmed.
    const john = await context.prisma.client.findFirstOrThrow({
      where: { firstName: 'John' },
    });
    expect(toolMessage && JSON.stringify(toolMessage)).not.toContain(john.id);
  });

  it(`limits an agent to ${MESSAGES_PER_MINUTE} messages a minute`, async () => {
    const a = await signIn(A_EMAIL);
    for (let index = 0; index < MESSAGES_PER_MINUTE; index += 1) {
      await start(a, `Message ${index}`);
    }
    const over = await a.post(BASE, { content: 'One more' });
    expect(over.status).toBe(429);
    expect(over.headers['retry-after']).toBeDefined();
    // Another agent is not affected.
    await start(await signIn(B_EMAIL), 'Hi');
  });
});
