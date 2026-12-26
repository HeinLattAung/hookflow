import { randomUUID } from 'node:crypto';
import { HookFlow, verifyWebhook } from '@hookflow/sdk';
import { API_URL } from '../stack.ts';
import { expect, test } from './fixtures.ts';

test('a new user sends a first webhook', async ({ page, receiver }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Create an account' }).click();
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

  await page.getByRole('link', { name: 'Add an endpoint' }).click();
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('URL').fill(receiver.url);
  await dialog.getByLabel('Event types').fill('order/created');
  await dialog.getByRole('button', { name: 'Add endpoint' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'must look like order.created',
  );
  await dialog.getByLabel('Event types').fill('order.created, order.paid');
  await dialog.getByRole('button', { name: 'Add endpoint' }).click();
  const secret = await dialog.getByText(/^whsec_/).innerText();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(receiver.url)).toBeVisible();

  await page.getByRole('link', { name: 'API keys' }).click();
  await page.getByRole('button', { name: 'Create API key' }).click();
  await dialog.getByLabel('Name').fill('Server');
  await dialog.getByRole('button', { name: 'Create API key' }).click();
  const apiKey = await dialog.getByText(/^hf_live_/).innerText();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(apiKey)).toHaveCount(0); // never shown again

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

  await page.getByRole('link', { name: 'Events' }).click();
  await expect(page.getByRole('row', { name: /order.canceled/ })).toContainText(
    'No endpoint wanted it',
  );
  const row = page.getByRole('row', { name: /order.created/ });
  await expect(row).toContainText('Delivered');
  await row.getByRole('link').click();
  await expect(page.locator('pre')).toContainText('မင်္ဂလာပါ');

  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByRole('cell', { name: '100%' })).toBeVisible();
});
