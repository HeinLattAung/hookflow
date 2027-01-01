import { HookFlow } from '@hookflow/sdk';
import { createOrganization, createProject, register } from '../account.ts';
import { API_URL } from '../stack.ts';
import { expect, signIn, test } from './fixtures.ts';
import { expectCheap, watchMotion } from './motion.ts';

// One account for all, because the API limits how many one address can create.
let user: Awaited<ReturnType<typeof register>>;
test.beforeAll(async () => {
  user = await register();
});

async function setUp(url: string) {
  const organizationId = await createOrganization(user.token);
  const project = await createProject(user.token, organizationId, url);
  const hookflow = new HookFlow({ apiKey: project.key, baseUrl: API_URL });
  return { ...project, user, hookflow };
}

test('a failed delivery is found, fixed and replayed', async ({
  page,
  receiver,
}) => {
  receiver.answer = (response) => response.writeHead(404).end('wrong path');
  const { projectId, user, hookflow } = await setUp(receiver.url);
  await hookflow.sendEvent({ eventType: 'order.created', data: { id: 1 } });

  const take = await watchMotion(page);
  await page.goto(`/projects/${projectId}`);
  await signIn(page, user);
  await page.getByRole('link', { name: 'See the failures' }).click();
  const rows = page
    .getByRole('group', { name: 'Deliveries', exact: true })
    .getByRole('link');
  await rows.click();
  const details = page.getByRole('region', { name: 'Details' });
  const title = details.getByRole('heading', { level: 2 });
  await expect(title).toHaveText(/^Port \d+ did not take it$/);
  await expect(details.getByRole('status').first()).toContainText(
    'order.created did not reach 127.0.0.1',
  );
  await expect(details.getByText('Refused with 404').first()).toBeVisible();
  const shutter = details.locator('.shutter');
  await expect(shutter).not.toHaveAttribute('data-up');
  await page.waitForTimeout(300);
  await take();
  await expect(page.getByText('Check the URL of the endpoint')).toBeVisible();
  await expect(page.getByText('wrong path')).toBeVisible();
  const failure = page.url();

  // Sent again and watched beside the list, without another page.
  receiver.answer = (response) => response.end('fine now');
  await page.getByRole('button', { name: 'Send again', exact: true }).click();
  await expect(title).toHaveText(/^Port \d+ opened the door$/);
  await expect(shutter).toHaveAttribute('data-up');
  await page.waitForTimeout(300);
  const opened = await take();
  expectCheap(opened, 'the shop opens');
  expect(opened).toContainEqual({
    tag: 'g',
    properties: ['scale', 'scale'],
    ms: 300,
  });
  await expect(page.getByText('Accepted with 200')).toBeVisible();
  await expect(page.getByText('fine now')).toBeVisible();
  await expect(page).toHaveURL(/status=dead&latest=true&endpointId=/);
  expect(receiver.received).toHaveLength(2);
  // The old failure needs nobody's attention any more, but stays in the log.
  await expect(page.getByText('Nothing failed')).toBeVisible();
  await page.getByLabel('Hide sent again').uncheck();
  await expect(rows).toHaveCount(1);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'All' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.goto(failure);
  await expect(page.getByText('It was sent again')).toContainText('delivered');
  await page.getByRole('link', { name: 'See the newest delivery' }).click();
  await expect(title).toHaveText(/^Port \d+ opened the door$/);

  // The event shows the same shop, and leads back to the delivery.
  await page.getByRole('link', { name: 'See the event' }).click();
  const doors = page.getByRole('link', { name: /^127.0.0.1.*Delivered/ });
  await expect(doors).toHaveCount(1);
  await doors.click();
  await expect(title).toHaveText(/^Port \d+ opened the door$/);
});

test('from a failure to sent again with the keyboard alone', async ({
  page,
  receiver,
}) => {
  receiver.answer = (response) => response.writeHead(400).end();
  const { projectId, user, hookflow } = await setUp(receiver.url);
  for (const eventType of ['order.created', 'order.paid', 'order.shipped']) {
    await hookflow.sendEvent({ eventType, data: {} });
  }
  await page.goto(`/projects/${projectId}/deliveries?status=dead&latest=true`);
  await signIn(page, user);
  const title = (type: string) =>
    page.getByRole('status').filter({ hasText: `${type} did not reach` });
  const newest = page.getByRole('link', { name: /^order.shipped/ });
  await newest.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(title('order.paid')).toBeVisible();
  await page.keyboard.press('ArrowDown'); // the details follow
  await expect(title('order.created')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(title('order.shipped')).toBeVisible();
  // Rows are one stop, so the details come right after them.
  receiver.answer = (response) => response.end('ok');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'order.shipped reached' }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Details' })).toBeFocused();
});

test('on a phone, details have a way back to the same row', async ({
  page,
  receiver,
}) => {
  receiver.answer = (response) => response.writeHead(400).end();
  await page.setViewportSize({ width: 375, height: 600 });
  const { projectId, user, hookflow } = await setUp(receiver.url);
  for (let id = 1; id <= 12; id++) {
    await hookflow.sendEvent({ eventType: `order.number${id}`, data: {} });
  }
  await page.goto(`/projects/${projectId}/deliveries`);
  await signIn(page, user);
  await page.getByRole('button', { name: 'Failed', exact: true }).click();
  const row = page.getByRole('link', { name: /^order.number1 / });
  await row.click();
  const title = page.getByRole('heading', {
    level: 2,
    name: /did not take it$/,
  });
  await expect(title).toBeInViewport();
  await expect(row).toBeHidden();
  await page.getByRole('link', { name: 'All deliveries' }).click();
  await expect(page).toHaveURL(/deliveries\?status=dead&latest=true$/);
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport();
});

test('many failures are sent again together', async ({ page, receiver }) => {
  receiver.answer = (response) => response.writeHead(400).end();
  const { projectId, user, hookflow } = await setUp(receiver.url);
  for (const eventType of ['order.created', 'order.paid']) {
    await hookflow.sendEvent({ eventType, data: {} });
  }
  await expect.poll(() => receiver.received.length).toBe(2);
  await page.goto(`/projects/${projectId}/deliveries?status=dead&latest=true`);
  await signIn(page, user);
  receiver.answer = (response) => response.end('ok');
  const send = { name: 'Send failures again' };
  await page.getByRole('button', send).click();
  await page.getByRole('dialog').getByRole('button', send).click();
  await expect(page.getByText('are being sent again')).toBeVisible();
  await expect(page.getByText('Nothing failed')).toBeVisible();
  expect(receiver.received).toHaveLength(4);
});

test('a temporary failure is retried while the page is open', async ({
  page,
  receiver,
}) => {
  receiver.answer = (response) =>
    receiver.received.length === 1
      ? response.writeHead(503).end('busy')
      : response.end('ok');
  const { projectId, user, hookflow } = await setUp(receiver.url);
  await hookflow.sendEvent({ eventType: 'order.paid', data: {} });

  const take = await watchMotion(page);
  await page.goto(`/projects/${projectId}/deliveries`);
  await signIn(page, user);
  await page.getByRole('link', { name: /order.paid/ }).click();
  await expect(page.getByText('Nobody answered yet')).toBeVisible();
  await expect(page.getByText('Refused with 503').first()).toBeVisible();
  await expect(page.getByText(/^Attempt 2 is due/)).toBeVisible();
  await page.waitForTimeout(300);
  await take();
  // The first wait is 5 to 7.5 seconds.
  await expect(page.getByText('Accepted with 200')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText(/^Accepted on attempt 2, after/)).toBeVisible();
  await page.waitForTimeout(300);
  expectCheap(await take(), 'a new attempt');
  // Every attempt keeps its own answer.
  await page.getByRole('button', { name: /^Attempt 1/ }).click();
  await expect(page.getByText('busy')).toBeVisible();

  // A new row pushes the others down, and the colour follows the open one.
  await hookflow.sendEvent({ eventType: 'order.created', data: {} });
  const newest = page.getByRole('link', { name: /order.created/ });
  await newest.waitFor();
  await page.waitForTimeout(300);
  const added = await take();
  expectCheap(added, 'a new row');
  expect(added).toContainEqual({
    tag: 'ul',
    properties: ['translate'],
    ms: 300,
  });
  await newest.click();
  await expect(newest).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(300);
  const opened = await take();
  expectCheap(opened, 'opening another delivery');
  expect(opened).toContainEqual({
    tag: 'span',
    properties: ['translate'],
    ms: 200,
  });
});
