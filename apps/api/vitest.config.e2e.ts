import { defineConfig } from 'vitest/config';
import { buildE2eEnv } from './test/support/e2e-env.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Needs Postgres and Redis (npm run services:up). Uses a separate
    // "<db>_test" database that is migrated before the run.
    env: buildE2eEnv(),
    globalSetup: ['./test/support/global-setup.ts'],
    // One shared database: test files must not run at the same time.
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
