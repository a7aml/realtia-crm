import { execSync } from 'node:child_process';
import { assertTestDatabase, buildE2eEnv } from './e2e-env.js';

/**
 * Empties every table first, so new constraints in a migration always meet
 * an empty database. Rows left by the previous run could break them, and
 * Prisma does not run a migration in one transaction (a failure leaves the
 * statements before it applied).
 */
const EMPTY_ALL_TABLES = `
DO $$
DECLARE tables text;
BEGIN
  SELECT string_agg(format('%I', tablename), ', ') INTO tables
  FROM pg_tables
  WHERE schemaname = 'public' AND tablename <> '_prisma_migrations';
  IF tables IS NOT NULL THEN
    EXECUTE 'TRUNCATE TABLE ' || tables || ' CASCADE';
  END IF;
END $$;`;

/** Creates the test database if needed, empties it and applies every migration. */
export default function setup(): void {
  const env = buildE2eEnv();
  assertTestDatabase(env.DIRECT_URL);
  const options = {
    env: { ...process.env, DIRECT_URL: env.DIRECT_URL },
    stdio: 'pipe' as const,
  };
  try {
    execSync('npx prisma db execute --stdin', {
      ...options,
      input: EMPTY_ALL_TABLES,
    });
  } catch {
    // First run: the database does not exist yet; migrate deploy creates it.
  }
  execSync('npx prisma migrate deploy', options);
}
