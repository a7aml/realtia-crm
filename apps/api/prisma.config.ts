import { defineConfig } from 'prisma/config';

// Prisma 7 does not load .env automatically. Load it here if it exists
// (in production the variables come from the host environment instead).
try {
  process.loadEnvFile();
} catch {
  // No .env file: rely on the environment.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // The CLI (migrate, db pull, studio) uses the direct, non-pooled connection.
    // The app itself connects with DATABASE_URL (pooled) via the pg driver adapter.
    url: process.env['DIRECT_URL'],
  },
});
