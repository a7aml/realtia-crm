import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { MailSender } from '../../src/modules/mail/mail-sender.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { assertTestDatabase } from './e2e-env.js';
import { FakeMailSender } from './fake-mail-sender.js';

export interface TestContext {
  app: NestExpressApplication;
  server: App;
  prisma: PrismaService;
  mail: FakeMailSender;
}

/** The real app (same setup as production) with a fake mail sender. */
export async function createTestApp(): Promise<TestContext> {
  const mail = new FakeMailSender();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailSender)
    .useValue(mail)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bufferLogs: true,
  });
  configureApp(app);
  await app.init();
  return {
    app,
    server: app.getHttpServer() as App,
    prisma: app.get(PrismaService),
    mail,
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
  context.mail.reset();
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
