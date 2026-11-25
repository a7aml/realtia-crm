import { CLIENTS, type ClientData } from './client-data.js';
import {
  DEMO_CURRENCY,
  daysFromNow,
  pickByIndex,
  requireId,
} from './helpers.js';
import type {
  Db,
  IdsByKey,
  SeedRefs,
  SeededProperty,
  SeededUsers,
} from './types.js';

/** Listings the portal client has saved. */
const SAVED_BY_PORTAL_CLIENT = [
  'orchard-condo',
  'river-valley-condo',
  'holland-townhouse',
];

function toEmail({ firstName, lastName }: ClientData): string {
  return (
    `${firstName}.${lastName}`.toLowerCase().replace(/\s+/g, '') +
    '@example.com'
  );
}

interface CreateClientInput {
  client: ClientData;
  users: SeededUsers;
  leadSourceIds: IdsByKey;
}

async function createClient(db: Db, input: CreateClientInput): Promise<string> {
  const { client, users, leadSourceIds } = input;
  const {
    key,
    leadSourceKey,
    agentIndex,
    preference,
    hasPortalLogin,
    ...fields
  } = client;
  const created = await db.client.create({
    data: {
      ...fields,
      email: toEmail(client),
      userId: hasPortalLogin ? users.clientPortalUserId : null,
      assignedAgentId: pickByIndex(users.agents, agentIndex).profileId,
      leadSourceId: requireId(leadSourceIds, leadSourceKey),
      preference: {
        create: {
          ...preference,
          currency: DEMO_CURRENCY,
          moveInDate: daysFromNow(90),
        },
      },
    },
    select: { id: true },
  });
  return created.id;
}

async function seedSavedProperties(
  db: Db,
  clientId: string,
  properties: Map<string, SeededProperty>,
): Promise<void> {
  await db.savedProperty.createMany({
    data: SAVED_BY_PORTAL_CLIENT.map((propertyKey) => {
      const property = properties.get(propertyKey);
      if (!property) {
        throw new Error(`Unknown property "${propertyKey}"`);
      }
      return { clientId, propertyId: property.id };
    }),
  });
}

type ClientRefs = Pick<SeedRefs, 'users' | 'leadSourceIds' | 'properties'>;

export async function seedClients(db: Db, refs: ClientRefs): Promise<IdsByKey> {
  const { users, leadSourceIds, properties } = refs;
  const ids: IdsByKey = new Map();
  for (const client of CLIENTS) {
    const clientId = await createClient(db, { client, users, leadSourceIds });
    ids.set(client.key, clientId);
    if (client.hasPortalLogin) {
      await seedSavedProperties(db, clientId, properties);
    }
  }
  return ids;
}
