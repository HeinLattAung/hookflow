import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: './test/global-setup.ts',
    setupFiles: './test/use-test-database.ts',
    // Real environment variables win over .env, so tests never use local secrets.
    env: {
      NODE_ENV: 'test',
      CORS_ORIGIN: 'http://localhost:3000',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'test-access-secret'.repeat(2),
      ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
      ENCRYPTION_KEY_VERSION: '1',
      ALLOW_PRIVATE_ENDPOINTS: 'false',
      TRUST_PROXY_HOPS: '0',
    },
  },
});
