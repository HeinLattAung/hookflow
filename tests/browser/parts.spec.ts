import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { expectCheap, type Move, watchMotion } from './motion.ts';

test('menus and dialogs work with the keyboard alone', async ({ page }) => {
  await page.goto('/design');
  const select = page.getByRole('combobox', { name: 'Endpoint', exact: true });
  await select.press('Enter');
  await page.getByRole('option', { name: 'All endpoints' }).press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(select).toHaveText('https://billing.example.com/hooks');
  await expect(select).toBeFocused();

  const more = page.getByRole('button', { name: 'More' });
  await more.press('Enter');
  await page.getByRole('menuitem', { name: 'Edit' }).press('End');
  await page.keyboard.press('Enter');
  // The safe choice has the focus, and a click outside is not an answer.
  const confirm = page.getByRole('alertdialog', { name: 'Delete endpoint' });
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.mouse.click(5, 5);
  await expect(confirm).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirm).toBeHidden();
  await expect(more).toBeFocused();
});

test('a failure is read out, stays, and closes from the keyboard', async ({
  page,
}) => {
  await page.goto('/design');
  await page.getByRole('button', { name: 'It failed' }).click();
  const text = 'The endpoint could not be deleted';
  // Screen readers get the text here. The visible copy is hidden from them
  // until it has the focus, so that they do not say it twice.
  await expect(page.getByRole('alert').filter({ hasText: text })).toHaveCount(
    1,
  );
  await page.keyboard.press('F6'); // to the messages
  await page.keyboard.press('Tab');
  const message = page.getByRole('alertdialog', { name: text });
  await expect(message).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(message.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(message).toBeHidden();
});

for (const width of [375, 768, 1440, 1920]) {
  test(`every part fits in ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/design');
    const overflow = await page.evaluate(
      'document.documentElement.scrollWidth - innerWidth',
    );
    expect(overflow).toBe(0);
  });
}

test('a long address keeps its end, which names the endpoint', async ({
  page,
}) => {
  await page.goto('/design');
  const start = page.getByText('shop.example.com/webhooks', { exact: true });
  for (const [index, name] of ['/warehouse', '/email'].entries()) {
    const isCut = (element: HTMLElement) =>
      element.scrollWidth > element.clientWidth;
    expect(await start.nth(index).evaluate(isCut)).toBe(true);
    const end = page.getByText(name, { exact: true }).first();
    expect(await end.evaluate(isCut)).toBe(false);
  }
});

test('a shop says with its shutter whether it is open', async ({ page }) => {
  await page.goto('/design');
  const shutter = (shop: string) =>
    page
      .getByRole('img', { name: shop, exact: true })
      .locator('.shutter')
      .evaluate((element) => element.getBoundingClientRect().height);
  expect(await shutter('Night Shop, closed')).toBeGreaterThan(50);
  expect(await shutter('Accounting, open')).toBe(0);
  await page.getByRole('button', { name: 'Open the first shop' }).click();
  await expect.poll(() => shutter('Night Shop, open')).toBe(0);
});

/** Uses every part that moves, and returns what moved during each action. */
async function motion(page: Page) {
  const take = await watchMotion(page);
  await page.goto('/design');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const actions = {
    'press a button': async () => {
      await button('With an icon').hover();
      await page.mouse.down();
      await page.waitForTimeout(50);
      await page.mouse.up();
    },
    'choose one of a few': () => button('Dark').click(),
    'open and close a menu': async () => {
      await button('More').click();
      await expect(page.getByRole('menu')).toBeVisible();
      await page.waitForTimeout(100);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toBeHidden();
    },
    'open and close a dialog': async () => {
      await button('Open a dialog').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.waitForTimeout(100);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    },
    'open a shop': () => button('Open the first shop').click(),
    'show a message': () => button('It worked').click(),
  };
  const moved: Record<string, Move[]> = {};
  for (const [name, act] of Object.entries(actions)) {
    await act();
    await page.waitForTimeout(350);
    moved[name] = await take();
  }
  return moved;
}

test('only cheap properties move, and only for a moment', async ({ page }) => {
  for (const [action, moved] of Object.entries(await motion(page))) {
    expectCheap(moved, action);
  }
});

test('with reduced motion everything changes at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [action, moved] of Object.entries(await motion(page))) {
    expect(moved, action).toEqual([]);
  }
});

test('a closed dialog is only a picture until it is gone', async ({ page }) => {
  await page.goto('/design');
  await page.getByRole('button', { name: 'Open a dialog' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('URL').fill('https://typed.example.com');
  const left = await page.evaluate(async () => {
    const dialog = document.querySelector<HTMLElement>('[data-modal]')!;
    [...dialog.querySelectorAll('button')]
      .find((button) => button.textContent === 'Cancel')!
      .click();
    await new Promise(requestAnimationFrame);
    return {
      isShown: dialog.isConnected,
      isInert: dialog.inert,
      isModal: dialog.matches('[data-modal]'),
      url: dialog.querySelector('input')!.value,
    };
  });
  expect(left).toEqual({
    isShown: true,
    isInert: true,
    isModal: false,
    url: 'https://typed.example.com',
  });
  await expect(page.locator('body > [inert]')).toHaveCount(0);
});
