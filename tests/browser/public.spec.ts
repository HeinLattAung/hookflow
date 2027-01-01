import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { expectCheap, watchMotion } from './motion.ts';

const overflow = (page: Page) =>
  page.evaluate('document.documentElement.scrollWidth - innerWidth');

test('a visitor breaks and repairs a delivery', async ({ page }) => {
  await page.goto('/');
  const picture = page.getByRole('region', { name: /fails and recovers/ });
  const attempts = picture.getByRole('button', { name: /^Attempt/ });
  await expect(attempts).toHaveCount(4);

  await picture.getByRole('button', { name: 'Break the receiver' }).click();
  await expect(picture.getByText('HookFlow keeps trying')).toBeVisible();
  await expect(attempts).toHaveCount(2);
  await picture.getByRole('button', { name: 'Repair the receiver' }).click();
  await expect(
    picture.getByText('order.created arrived at attempt'),
  ).toBeVisible();

  // Without a repair it gives up, and can be sent again.
  await picture.getByRole('button', { name: 'Break the receiver' }).click();
  await expect(picture.getByText('stopped after 5 attempts')).toBeVisible({
    timeout: 20_000,
  });
  await attempts.first().click();
  await expect(picture.getByText('Attempt 1: Refused with 503')).toBeVisible();
  await picture.getByRole('button', { name: 'Repair and send again' }).click();
  await expect(picture.getByText('at the first attempt')).toBeVisible();
});

test('the webhook on the first page has a real signature', async ({ page }) => {
  await page.goto('/');
  const text = await page
    .locator('pre', { hasText: 'X-HookFlow-Signature' })
    .innerText();
  const [head, body] = text.split('\n\n') as [string, string];
  const timestamp = Number(/Timestamp: (\d+)/.exec(head)![1]);
  const hmac = createHmac('sha256', 'whsec_example');
  hmac.update(`${timestamp}.${body}`);
  expect(head).toContain(`v1=${hmac.digest('hex')}`);
});

test('signing in and creating an account keep the way back', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/login?next=%2Fprojects');
  await page.goto('/login?next=/projects/some-id');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page).toHaveURL('/register?next=%2Fprojects%2Fsome-id');
  // The picture beside the form is no stop for the keyboard.
  await page.getByLabel('Name').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('link', { name: 'HookFlow' })).toBeFocused();
});

for (const width of [375, 768, 1440, 1920]) {
  test(`the public pages fit in ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/login', '/register']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await overflow(page), path).toBe(0);
    }
  });
}

test.describe('the route on the first page', () => {
  /** Whether every stop and line can be seen as it will stay. */
  const isWhole = (page: Page) =>
    page
      .getByRole('list', { name: 'Route of this delivery' })
      .evaluate((list) =>
        [...list.querySelectorAll('*')].every((part) => {
          const { opacity, scale } = getComputedStyle(part);
          return opacity === '1' && ['none', '1'].includes(scale);
        }),
      );

  test('draws itself once', async ({ page }) => {
    const take = await watchMotion(page);
    await page.goto('/');
    await expect.poll(() => isWhole(page)).toBe(true);
    await page.waitForTimeout(1500);
    expectCheap(await take(), 'opening the page');
    // Nothing moves again before someone asks for it, also when the phone is
    // turned and the route changes its direction.
    for (const width of [390, 844, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(200);
    }
    expect(await take()).toEqual([]);
    await page.getByRole('button', { name: 'Break the receiver' }).click();
    await page.getByRole('button', { name: /^Attempt 2/ }).waitFor();
    await page.waitForTimeout(300);
    const moved = await take();
    expectCheap(moved, 'breaking the receiver');
    // The stops that were there make room.
    expect(moved).toContainEqual(expect.objectContaining({ tag: 'li' }));
  });

  test('is there at once with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const take = await watchMotion(page);
    await page.goto('/', { waitUntil: 'commit' });
    await page.getByText('Break the receiver').waitFor();
    expect(await isWhole(page)).toBe(true);
    await page.getByRole('button', { name: 'Break the receiver' }).click();
    await page.getByRole('button', { name: /^Attempt 2/ }).waitFor();
    expect(await take()).toEqual([]);
  });

  test('does not need the scripts', async ({ page }) => {
    await page.route('**/*.js', (route) => route.abort());
    await page.goto('/');
    await expect.poll(() => isWhole(page)).toBe(true);
  });
});
