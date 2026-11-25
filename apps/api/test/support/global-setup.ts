import { execSync } from 'node:child_process';
import { assertTestDatabase, buildE2eEnv } from './e2e-env.js';

/** Creates the test database if needed and applies every migration. */
export default function setup(): void {
  const env = buildE2eEnv();
  assertTestDatabase(env.DIRECT_URL);
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DIRECT_URL: env.DIRECT_URL },
    stdio: 'pipe',
  });
}
