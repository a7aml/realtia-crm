import {
  ActivityType,
  TaskPriority,
  TaskStatus,
} from '../../src/generated/prisma/client.js';
import { daysFromNow, pickByIndex, requireId } from './helpers.js';
import type { Db, SeedRefs } from './types.js';

interface ActivityData {
  type: ActivityType;
  subject: string;
  body: string;
  agentIndex: number;
  daysAgo: number;
  clientKey?: string;
  ownerKey?: string;
}

const ACTIVITIES: ActivityData[] = [
  {
    type: ActivityType.CALL,
    subject: 'Intro call',
    body: 'Discussed budget and preferred areas.',
    agentIndex: 0,
    daysAgo: 30,
    clientKey: 'wei-jie',
  },
  {
    type: ActivityType.WHATSAPP,
    subject: 'Shared new listings',
    body: 'Sent three condos in Orchard.',
    agentIndex: 0,
    daysAgo: 25,
    clientKey: 'wei-jie',
  },
  {
    type: ActivityType.MEETING,
    subject: 'Price review',
    body: 'Agreed asking price with the owner.',
    agentIndex: 0,
    daysAgo: 40,
    ownerKey: 'kumar',
  },
  {
    type: ActivityType.EMAIL,
    subject: 'Rental shortlist',
    body: 'Shortlist of Tiong Bahru rentals.',
    agentIndex: 1,
    daysAgo: 14,
    clientKey: 'james',
  },
  {
    type: ActivityType.NOTE,
    subject: 'Lost reason',
    body: 'Client relocating overseas.',
    agentIndex: 2,
    daysAgo: 7,
    clientKey: 'sophie',
  },
  {
    type: ActivityType.SMS,
    subject: 'Viewing reminder',
    body: 'Reminder for tomorrow 10am.',
    agentIndex: 2,
    daysAgo: 1,
    clientKey: 'hannah',
  },
];

interface TaskData {
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  agentIndex: number;
  dueInDays: number;
  clientKey?: string;
}

const TASKS: TaskData[] = [
  {
    title: 'Send revised offer to owner',
    priority: TaskPriority.HIGH,
    status: TaskStatus.TODO,
    agentIndex: 0,
    dueInDays: 1,
    clientKey: 'wei-jie',
  },
  {
    title: 'Prepare contract documents',
    priority: TaskPriority.HIGH,
    status: TaskStatus.IN_PROGRESS,
    agentIndex: 2,
    dueInDays: 3,
    clientKey: 'chen-family',
  },
  {
    title: 'Follow up on new lead',
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.TODO,
    agentIndex: 2,
    dueInDays: 2,
    clientKey: 'arjun',
  },
  {
    title: 'Collect viewing feedback',
    priority: TaskPriority.LOW,
    status: TaskStatus.DONE,
    agentIndex: 1,
    dueInDays: -2,
    clientKey: 'james',
  },
  {
    title: 'Update listing photos',
    priority: TaskPriority.LOW,
    status: TaskStatus.CANCELLED,
    agentIndex: 1,
    dueInDays: -5,
  },
];

function optionalId(ids: SeedRefs['clientIds'], key: string | undefined) {
  return key === undefined ? null : requireId(ids, key);
}

type ActivityRefs = Pick<SeedRefs, 'users' | 'clientIds' | 'ownerIds'>;

export async function seedActivities(
  db: Db,
  refs: ActivityRefs,
): Promise<void> {
  await db.activity.createMany({
    data: ACTIVITIES.map(
      ({ agentIndex, daysAgo, clientKey, ownerKey, ...fields }) => ({
        ...fields,
        occurredAt: daysFromNow(-daysAgo),
        createdById: pickByIndex(refs.users.agents, agentIndex).userId,
        clientId: optionalId(refs.clientIds, clientKey),
        ownerId: optionalId(refs.ownerIds, ownerKey),
      }),
    ),
  });
}

export async function seedTasks(db: Db, refs: ActivityRefs): Promise<void> {
  await db.task.createMany({
    data: TASKS.map(({ agentIndex, dueInDays, clientKey, ...fields }) => ({
      ...fields,
      dueAt: daysFromNow(dueInDays, 9),
      assignedToId: pickByIndex(refs.users.agents, agentIndex).userId,
      createdById: refs.users.adminId,
      clientId: optionalId(refs.clientIds, clientKey),
      completedAt:
        fields.status === TaskStatus.DONE ? daysFromNow(dueInDays) : null,
    })),
  });
}
