import {
  ConversationType,
  NotificationType,
} from '../../src/generated/prisma/client.js';
import { daysFromNow } from './helpers.js';
import type { Db, SeedRefs } from './types.js';

interface ChatMessage {
  fromAgent: boolean;
  body: string;
}

const CLIENT_CHAT: ChatMessage[] = [
  { fromAgent: false, body: 'Hi Sarah, is the Orchard condo still available?' },
  {
    fromAgent: true,
    body: 'Yes! The owner countered at 98%. Shall we discuss?',
  },
  { fromAgent: false, body: 'Could we meet in the middle at 95%?' },
  { fromAgent: true, body: 'I have sent your counter-offer to the owner.' },
];

const OWNER_CHAT: ChatMessage[] = [
  {
    fromAgent: true,
    body: 'We received a counter-offer at 95% for the Orchard unit.',
  },
  { fromAgent: false, body: 'Thanks, let me think about it tonight.' },
];

interface ConversationInput {
  type: ConversationType;
  propertyId: string;
  agentUserId: string;
  otherUserId: string;
  messages: ChatMessage[];
}

async function createConversation(
  db: Db,
  input: ConversationInput,
): Promise<void> {
  const sentAt = input.messages.map((_, index) =>
    daysFromNow(-input.messages.length + index, 3),
  );
  // One conversation per client or owner: the record the portal login is
  // linked to (messages.md §1).
  const record =
    input.type === ConversationType.AGENT_CLIENT
      ? {
          clientId: (
            await db.client.findFirstOrThrow({
              where: { userId: input.otherUserId },
              select: { id: true },
            })
          ).id,
        }
      : {
          ownerId: (
            await db.owner.findFirstOrThrow({
              where: { userId: input.otherUserId },
              select: { id: true },
            })
          ).id,
        };
  await db.conversation.create({
    data: {
      type: input.type,
      ...record,
      propertyId: input.propertyId,
      lastMessageAt: sentAt[sentAt.length - 1] ?? null,
      participants: {
        create: [
          { userId: input.agentUserId, lastReadAt: new Date() },
          { userId: input.otherUserId, lastReadAt: sentAt[0] ?? null },
        ],
      },
      messages: {
        create: input.messages.map(({ fromAgent, body }, index) => ({
          senderId: fromAgent ? input.agentUserId : input.otherUserId,
          body,
          createdAt: sentAt[index],
        })),
      },
    },
  });
}

type ChatRefs = Pick<SeedRefs, 'users' | 'properties'>;

/** The portal client and portal owner each chat with their agent. */
export async function seedChat(db: Db, refs: ChatRefs): Promise<void> {
  const property = refs.properties.get('orchard-condo');
  const agent = refs.users.agents[0];
  if (!property || !agent) {
    throw new Error('Chat seed needs the Orchard condo and the first agent');
  }
  const base = { propertyId: property.id, agentUserId: agent.userId };
  await createConversation(db, {
    ...base,
    type: ConversationType.AGENT_CLIENT,
    otherUserId: refs.users.clientPortalUserId,
    messages: CLIENT_CHAT,
  });
  await createConversation(db, {
    ...base,
    type: ConversationType.AGENT_OWNER,
    otherUserId: refs.users.ownerPortalUserId,
    messages: OWNER_CHAT,
  });
}

export async function seedNotifications(
  db: Db,
  refs: Pick<SeedRefs, 'users'>,
): Promise<void> {
  const agent = refs.users.agents[0];
  if (!agent) {
    throw new Error('Notification seed needs the first agent');
  }
  await db.notification.createMany({
    data: [
      {
        userId: agent.userId,
        type: NotificationType.OFFER_RECEIVED,
        title: 'New counter-offer on Orchard condo',
      },
      {
        userId: agent.userId,
        type: NotificationType.VIEWING_REQUESTED,
        title: 'Viewing requested for Holland townhouse',
      },
      {
        userId: agent.userId,
        type: NotificationType.TASK_DUE,
        title: 'Task due tomorrow',
        readAt: daysFromNow(-1),
      },
      {
        userId: refs.users.clientPortalUserId,
        type: NotificationType.MESSAGE_RECEIVED,
        title: 'New message from Sarah',
      },
    ],
  });
}
