import { defineConfig, devices } from '@playwright/test';
import { DASHBOARD_URL } from './stack.ts';

export default defineConfig({
  testDir: './browser',
  outputDir: './test-results/browser',
  globalSetup: './browser/global-setup.ts',
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  // A test that only sometimes passes is a bug, so there are no retries.
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: DASHBOARD_URL,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
});
