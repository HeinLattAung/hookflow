import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:3120';

/** The public page on its own, without an API, as Vercel serves it. */
export default defineConfig({
  testDir: './showcase',
  outputDir: './test-results/showcase',
  fullyParallel: true,
  workers: 3,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL, ...devices['Desktop Chrome'] },
  webServer: {
    command:
      'rm -rf .next/server/route-cache && pnpm exec next start --hostname localhost --port 3120',
    cwd: '../apps/dashboard',
    url: baseURL,
  },
});
