import { HookFlow } from '@hookflow/sdk';
import { createOrganization, createProject, register } from '../account.ts';
import { API_URL } from '../stack.ts';
import { expect, signIn, test } from './fixtures.ts';

test('the overview shows what needs someone, until it is sent again', async ({
  page,
  receiver,
}) => {
  receiver.answer = (response) => response.writeHead(404).end();
  const user = await register();
  const organizationId = await createOrganization(user.token);
  const { projectId, key } = await createProject(
    user.token,
    organizationId,
    receiver.url,
  );
  const hookflow = new HookFlow({ apiKey: key, baseUrl: API_URL });
  await hookflow.sendEvent({ eventType: 'order.created', data: {} });
  await page.goto(`/projects/${projectId}`);
  await signIn(page, user);
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText(/^Port \d+ is not answering the door$/);
  await expect(page.getByText('1 delivery waits for you.')).toBeVisible();
  // The exact reason, and the delivery that it comes from.
  await page.getByRole('link', { name: 'Refused with 404' }).click();
  await expect(page.getByText('Check the URL of the endpoint')).toBeVisible();
  await page.goBack();
  // The menu of every page says it too.
  await expect(
    page.getByRole('link', { name: 'Deliveries 1 failed' }),
  ).toBeVisible();
  await expect(page.getByText('0 of 1 delivery arrived')).toBeVisible();

  // With that count, the tabs still fit on the narrowest phone.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByRole('button', { name: 'More pages' })).toBeInViewport(
    { ratio: 1 },
  );
  await page.setViewportSize(size);

  // The hour shows the failure itself, and it leads to the details.
  const lanes = page.getByRole('group', { name: /^Deliveries over time/ });
  const mark = lanes.getByTitle('order.created: Failed, 1 attempt');
  await mark.click();
  await expect(page.getByText('Check the URL of the endpoint')).toBeVisible();
  await page.goBack();

  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await expect(page).toHaveURL(/range=24h/);
  await expect(page.getByText('In the last 24 hours')).toBeVisible();
  await page.getByRole('button', { name: 'Hour', exact: true }).click();

  // The same numbers without a mouse, and as a table.
  await lanes.focus();
  const numbers = page.getByRole('status').filter({ hasText: ': 1 failed' });
  await expect(async () => {
    await page.keyboard.press('ArrowLeft'); // from the newest minute back
    await expect(numbers).toBeVisible({ timeout: 200 });
  }).toPass();
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(
    page.getByRole('columnheader', { name: 'Delivered late' }),
  ).toBeVisible();

  receiver.answer = (response) => response.end('ok');
  await page.getByRole('button', { name: 'Send 1 again' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Send/ }).click();
  await expect(title).toHaveText('Nothing needs you', { timeout: 15_000 });
  await expect(page.getByText('1 of 2 deliveries arrived')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Deliveries', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('cell', { name: '1 delivered' })).toBeVisible();
});
