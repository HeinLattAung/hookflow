import { randomUUID } from 'node:crypto';
import { HookFlow, verifyWebhook } from '@hookflow/sdk';
import { API_URL } from '../stack.ts';
import { expect, test } from './fixtures.ts';

test('a new user sends a first webhook', async ({
  page,
  context,
  receiver,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('link', { name: 'Create an account' }).first().click();
  await page.getByLabel('Name').fill('Aye Aye');
  await page.getByLabel('Email').fill(`${randomUUID()}@example.com`);
  await page.getByLabel('Password').fill('too short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/register/); // the browser refuses the form
  await page.getByLabel('Password').fill(randomUUID());
  await page.getByRole('button', { name: 'Create account' }).click();

  await page.getByLabel('Organization name').fill('Myanmar Shop');
  await page.getByLabel('Project name').fill('ဆိုင်');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(
    page.getByRole('heading', { name: 'Send your first webhook' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add endpoint' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('URL').fill(receiver.url);
  await dialog.getByLabel('Event types').fill('order/created');
  await dialog.getByRole('button', { name: 'Add endpoint' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Must look like order.created',
  );
  await dialog.getByLabel('Event types').fill('order.created, order.paid');
  await dialog.getByRole('button', { name: 'Add endpoint' }).click();
  const shown = page.getByRole('alertdialog');
  const secret = await shown.getByText(/^whsec_/).innerText();
  await shown.getByRole('button', { name: 'Copy' }).click();
  await shown.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('1 of 4 steps done')).toBeVisible();

  await page.getByRole('button', { name: 'Create API key' }).click();
  await dialog.getByLabel('Name').fill('Server');
  await dialog.getByRole('button', { name: 'Create API key' }).click();
  const apiKey = await shown.getByText(/^hf_live_/).innerText();
  await shown.getByRole('button', { name: 'Copy' }).click();
  await shown.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(apiKey)).toHaveCount(0); // never shown again
  await expect(page.getByText('2 of 4 steps done')).toBeVisible();

  const hookflow = new HookFlow({ apiKey, baseUrl: API_URL });
  const data = { orderId: 'ord_1', note: 'မင်္ဂလာပါ' };
  const { eventId } = await hookflow.sendEvent({
    eventType: 'order.created',
    data,
  });
  await hookflow.sendEvent({ eventType: 'order.canceled', data }); // unwanted

  await expect.poll(() => receiver.received.length).toBe(1);
  expect(verifyWebhook({ ...receiver.received[0]!, secret })).toMatchObject({
    id: eventId,
    data,
  });

  // The guide noticed it, without a reload.
  await expect(
    page.getByRole('heading', { name: 'Your first webhook arrived' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Go to the overview' }).click();
  await expect(
    page.getByRole('heading', { name: 'Nothing needs you' }),
  ).toBeVisible();
  await expect(page.getByRole('cell', { name: '100%' })).toBeVisible();

  await page.getByRole('link', { name: 'Events' }).click();
  await expect(
    page.getByRole('link', { name: /order.canceled No endpoint wanted it/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: /order.created 1 delivered/ }).click();
  await expect(page.locator('pre')).toContainText('မင်္ဂလာပါ');
});
