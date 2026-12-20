import {
  AiFailure,
  AiService,
  AiServiceError,
  type AiTurnRequest,
  type AiTurnResult,
} from '../src/common/ai/ai.service.js';
import {
  ClientStatus,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client.js';
import { MESSAGES_PER_MINUTE } from '../src/modules/assistant/assistant.types.js';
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
    kind: 'agent' | 'assistant' | 'action';
    text: string | null;
    action: { tool: string; ok: boolean; error: string | null } | null;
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
