import { ConversationType, UserRole } from '../../generated/prisma/client.js';
import { messagesPolicy } from './messages.policy.js';
import type { ConversationRow, MessagesViewer } from './messages.types.js';

const MINUTE_MS = 60_000;
const agent: MessagesViewer = {
  userId: 'agent-user',
  role: UserRole.AGENT,
  agentProfileId: 'profile-a',
};
const client: MessagesViewer = {
  userId: 'client-user',
  role: UserRole.CLIENT,
  agentProfileId: null,
};

const conversation = (
  overrides: Partial<ConversationRow> = {},
): ConversationRow => ({
  id: 'c1',
  type: ConversationType.AGENT_CLIENT,
  clientId: 'client-record',
  ownerId: null,
  createdAt: new Date(),
  lastMessageAt: null,
  recordName: 'Clara Lee',
  recordDeleted: false,
  agentProfileId: 'profile-a',
  agentUserId: 'agent-user',
  agentName: 'Sarah Lim',
  agentActive: true,
  portalUserId: 'client-user',
  portalActive: true,
  ...overrides,
});

describe('messagesPolicy', () => {
  it('opens for the record’s current agent and its linked login', () => {
    expect(messagesPolicy.canOpen(agent, conversation())).toBe(true);
    expect(messagesPolicy.canOpen(client, conversation())).toBe(true);
    // Reassigned, or unlinked: no longer theirs.
    expect(
      messagesPolicy.canOpen(
        agent,
        conversation({ agentProfileId: 'profile-b' }),
      ),
    ).toBe(false);
    expect(
      messagesPolicy.canOpen(client, conversation({ portalUserId: 'someone' })),
    ).toBe(false);
    // An owner login never opens a client's conversation.
    expect(
      messagesPolicy.canOpen(
        { ...client, role: UserRole.OWNER },
        conversation(),
      ),
    ).toBe(false);
  });

  it('never opens for admins or on a deleted record', () => {
    expect(
      messagesPolicy.canOpen(
        { userId: 'admin', role: UserRole.ADMIN, agentProfileId: null },
        conversation(),
      ),
    ).toBe(false);
    expect(
      messagesPolicy.canOpen(agent, conversation({ recordDeleted: true })),
    ).toBe(false);
  });

  it('is closed when the other side cannot read', () => {
    expect(messagesPolicy.isClosed(agent, conversation())).toBe(false);
    expect(
      messagesPolicy.isClosed(agent, conversation({ portalActive: false })),
    ).toBe(true);
    expect(
      messagesPolicy.isClosed(client, conversation({ agentActive: false })),
    ).toBe(true);
  });

  it('lets the sender delete within 15 minutes', () => {
    const now = new Date();
    const mine = {
      senderId: 'agent-user',
      createdAt: new Date(now.getTime() - 14 * MINUTE_MS),
      deletedAt: null,
    };
    expect(messagesPolicy.canDelete(agent, mine, now)).toBe(true);
    expect(
      messagesPolicy.canDelete(
        agent,
        { ...mine, createdAt: new Date(now.getTime() - 16 * MINUTE_MS) },
        now,
      ),
    ).toBe(false);
    expect(messagesPolicy.canDelete(client, mine, now)).toBe(false);
  });

  it('signals both sides', () => {
    expect(messagesPolicy.audience(conversation())).toEqual([
      'agent-user',
      'client-user',
    ]);
    expect(
      messagesPolicy.audience(conversation({ portalUserId: null })),
    ).toEqual(['agent-user']);
  });
});
