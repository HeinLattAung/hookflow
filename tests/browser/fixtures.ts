import { test as base, type Page } from '@playwright/test';
import { startReceiver } from '../receiver.ts';

export { expect } from '@playwright/test';

export const test = base.extend<{
  receiver: Awaited<ReturnType<typeof startReceiver>>;
}>({
  // eslint-disable-next-line no-empty-pattern
  receiver: async ({}, use) => {
    const receiver = await startReceiver();
    await use(receiver);
    receiver.stop();
  },
});

export async function signIn(
  page: Page,
  { email, password }: { email: string; password: string },
) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
