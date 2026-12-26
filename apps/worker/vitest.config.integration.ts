import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.integration-spec.ts'],
    // The files share one database and one Redis queue.
    fileParallelism: false,
    globalSetup: './test/global-setup.ts',
  },
});
