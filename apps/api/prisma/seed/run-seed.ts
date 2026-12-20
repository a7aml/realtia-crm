import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { clearDatabase } from './clear-database.js';
import { seedActivities, seedTasks } from './seed-activities.js';
import { seedAgencySettings } from './seed-agency-settings.js';
import { seedChat, seedNotifications } from './seed-chat.js';
import { seedClients } from './seed-clients.js';
import { seedDeals } from './seed-deals.js';
import { seedDocuments } from './seed-documents.js';
import { seedHistory } from './seed-history.js';
import { seedLeadSources } from './seed-lead-sources.js';
import { seedOwners } from './seed-owners.js';
import { seedProperties } from './seed-properties.js';
import { seedUsers } from './seed-users.js';
import { seedViewings } from './seed-viewings.js';
import type { SeedRefs } from './types.js';

/** Builds the reference rows every later step links to. */
async function seedReferences(prisma: PrismaClient): Promise<SeedRefs> {
  const users = await seedUsers(prisma);
  const leadSourceIds = await seedLeadSources(prisma);
  const ownerIds = await seedOwners(prisma, users);
  const properties = await seedProperties(prisma, users, ownerIds);
  const clientIds = await seedClients(prisma, {
    users,
    leadSourceIds,
    properties,
  });
  return { users, leadSourceIds, ownerIds, properties, clientIds };
}

/** Empties the database, then writes the full demo data set. */
export async function runSeed(prisma: PrismaClient): Promise<void> {
  await clearDatabase(prisma);
  await seedAgencySettings(prisma);
  const refs = await seedReferences(prisma);
  await seedDeals(prisma, refs);
  await seedHistory(prisma, refs);
  await seedViewings(prisma, refs);
  await seedActivities(prisma, refs);
  await seedTasks(prisma, refs);
  await seedDocuments(prisma, refs);
  await seedChat(prisma, refs);
  await seedNotifications(prisma, refs);
}
