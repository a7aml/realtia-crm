import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Self-contained test env: no .env file or running database needed.
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'fatal',
      CORS_ORIGINS: 'http://localhost:3000',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    },
  },
});
