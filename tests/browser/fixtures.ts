import { expect, test as base, type Page } from '@playwright/test';
import { startReceiver } from '../receiver.ts';

export { expect } from '@playwright/test';

export const test = base.extend<{
  receiver: Awaited<ReturnType<typeof startReceiver>>;
  /** Only the tests that attack a page want the browser to refuse something. */
  mayRefuse: boolean;
}>({
  mayRefuse: [false, { option: true }],
  // The protection must never stop HookFlow itself, so each test checks that.
  page: async ({ page, mayRefuse }, use) => {
    const refused: string[] = [];
    page.on('console', (message) => {
      if (/Content Security Policy|Permissions policy/i.test(message.text())) {
        refused.push(message.text());
      }
    });
    await use(page);
    if (!mayRefuse) expect(refused).toEqual([]);
  },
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
