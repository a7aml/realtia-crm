// Demo data for local development (docs/database_rules.md §7).
// Run with: npm run db:seed. Never runs in production.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { assertSafeToSeed } from './seed/guard.js';
import { runSeed } from './seed/run-seed.js';

async function main(): Promise<void> {
  // CLI tasks use the direct (non-pooled) connection.
  const connectionString = process.env.DIRECT_URL;
  if (!connectionString) {
    throw new Error('DIRECT_URL is not set.');
  }
  assertSafeToSeed(connectionString, process.env.NODE_ENV);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    await runSeed(prisma);
    process.stdout.write('Seed complete.\n');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`Seed failed: ${String(error)}\n`);
  process.exitCode = 1;
});
