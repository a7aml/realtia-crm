import type { PrismaClient } from '../../src/generated/prisma/client.js';

const MIGRATIONS_TABLE = '_prisma_migrations';

/**
 * Empties every app table so the seed can run any number of times.
 * Table names come from the Postgres catalog (never from user input), and
 * identifiers cannot be bound as query parameters, hence the raw statement.
 */
export async function clearDatabase(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> ${MIGRATIONS_TABLE}
  `;
  if (tables.length === 0) {
    return;
  }
  const tableList = tables
    .map(({ tablename }) => `"public"."${tablename}"`)
    .join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tableList} CASCADE`);
}
