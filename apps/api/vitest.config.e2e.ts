import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Real environment variables win over .env, so tests never use local secrets.
    env: {
      NODE_ENV: 'test',
      CORS_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'test-access-secret'.repeat(2),
      JWT_REFRESH_SECRET: 'test-refresh-secret'.repeat(2),
      ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
    },
  },
});
