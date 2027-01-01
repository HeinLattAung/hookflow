import { defineConfig } from '@playwright/test';
import browser from './playwright.config.ts';

/** One test at a time, so that they do not slow each other down. */
export default defineConfig({
  ...browser,
  testDir: './speed',
  outputDir: './test-results/speed',
  globalSetup: './speed/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  // Recording a trace takes time that would be measured too.
  use: { ...browser.use, trace: 'off' },
});
