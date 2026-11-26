import type { Abstract, Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { assertTestDatabase } from './e2e-env.js';

export interface TestContext {
  app: NestExpressApplication;
  server: App;
  prisma: PrismaService;
}

/** A provider replaced for a test file (e.g. external services). */
export interface ProviderOverride {
  token: Type | Abstract<unknown> | string | symbol;
  value: unknown;
}

/**
 * The real app, with the same setup as production. Overrides replace
 * providers that call external services (storage, queues).
 */
export async function createTestApp(
  overrides: ProviderOverride[] = [],
): Promise<TestContext> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  for (const { token, value } of overrides) {
    builder.overrideProvider(token).useValue(value);
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bufferLogs: true,
  });
  configureApp(app);
  await app.init();
  return {
    app,
    server: app.getHttpServer() as App,
    prisma: app.get(PrismaService),
  };
}

/** Empty tables and test-only Redis keys, so every test starts clean. */
export async function resetState(context: TestContext): Promise<void> {
  assertTestDatabase(process.env.DATABASE_URL ?? '');
  const tables = await context.prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  const list = tables.map(({ tablename }) => `"${tablename}"`).join(', ');
  await context.prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
  await clearTestRedisKeys();
}

async function clearTestRedisKeys(): Promise<void> {
  // A client without the app's key prefix, so matched keys can be deleted as-is.
  const redis = new Redis(process.env.REDIS_URL ?? '');
  try {
    const keys = await redis.keys('realtia:test:*');
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } finally {
    redis.disconnect();
  }
}
