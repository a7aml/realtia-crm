import { OwnerType } from '../../src/generated/prisma/client.js';
import { pickByIndex } from './helpers.js';
import type { Db, IdsByKey, SeededUsers } from './types.js';

interface OwnerData {
  key: string;
  type: OwnerType;
  firstName: string;
  lastName: string;
  phone: string;
  agentIndex: number;
  hasPortalLogin?: boolean;
}

/** The first owner matches the owner portal login in seed-users. */
const OWNERS: OwnerData[] = [
  {
    key: 'kumar',
    type: OwnerType.BOTH,
    firstName: 'Kumar',
    lastName: 'Pillai',
    phone: '+6598765501',
    agentIndex: 0,
    hasPortalLogin: true,
  },
  {
    key: 'grace',
    type: OwnerType.SELLER,
    firstName: 'Grace',
    lastName: 'Ho',
    phone: '+6598765502',
    agentIndex: 0,
  },
  {
    key: 'hafiz',
    type: OwnerType.LANDLORD,
    firstName: 'Hafiz',
    lastName: 'Ismail',
    phone: '+6598765503',
    agentIndex: 1,
  },
  {
    key: 'li-ting',
    type: OwnerType.SELLER,
    firstName: 'Li Ting',
    lastName: 'Goh',
    phone: '+6598765504',
    agentIndex: 1,
  },
  {
    key: 'robert',
    type: OwnerType.LANDLORD,
    firstName: 'Robert',
    lastName: 'Fernandez',
    phone: '+6598765505',
    agentIndex: 2,
  },
  {
    key: 'mei-ling',
    type: OwnerType.BOTH,
    firstName: 'Mei Ling',
    lastName: 'Wong',
    phone: '+6598765506',
    agentIndex: 2,
  },
];

function toEmail({ firstName, lastName }: OwnerData): string {
  return (
    `${firstName}.${lastName}`.toLowerCase().replace(/\s+/g, '') +
    '@example.com'
  );
}

export async function seedOwners(
  db: Db,
  users: SeededUsers,
): Promise<IdsByKey> {
  const ids: IdsByKey = new Map();
  for (const owner of OWNERS) {
    const { key, agentIndex, hasPortalLogin, ...fields } = owner;
    const created = await db.owner.create({
      data: {
        ...fields,
        email: toEmail(owner),
        userId: hasPortalLogin ? users.ownerPortalUserId : null,
        assignedAgentId: pickByIndex(users.agents, agentIndex).profileId,
        notes: hasPortalLogin ? 'Has portal access.' : null,
      },
      select: { id: true },
    });
    ids.set(key, created.id);
  }
  return ids;
}
