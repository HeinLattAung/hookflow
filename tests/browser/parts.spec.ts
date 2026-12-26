import { expect, test } from './fixtures.ts';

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
