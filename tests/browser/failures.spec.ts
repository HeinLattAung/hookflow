import { HookFlow } from '@hookflow/sdk';
import { createOrganization, createProject, register } from '../account.ts';
import { API_URL } from '../stack.ts';
import { expect, signIn, test } from './fixtures.ts';

async function setUp(url: string) {
  const user = await register();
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

  await page.goto(`/projects/${projectId}`);
  await signIn(page, user);
  await page.getByRole('link', { name: 'See the failures' }).click();
  await page
    .getByRole('row', { name: /order.created/ })
    .getByRole('link')
    .click();
  await expect(page.getByText('Attempt 1: refused with 404')).toBeVisible();
  await expect(page.getByText('wrong path')).toBeVisible();

  receiver.answer = (response) => response.end('ok');
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await expect(page.getByText(', by a replay')).toBeVisible();
  await expect(page.getByText('Attempt 1: accepted with 200')).toBeVisible();
  expect(receiver.received).toHaveLength(2);

  // The old failure stays in the log, but needs nobody's attention any more.
  await page.getByRole('link', { name: 'Deliveries' }).click();
  await expect(page.getByRole('row', { name: /order.created/ })).toHaveCount(2);
  await page.getByLabel('Status').selectOption('Failed');
  await expect(page.getByRole('row', { name: /order.created/ })).toHaveCount(1);
  await page.getByLabel('Hide replayed').check();
  await expect(page.getByText('No deliveries match')).toBeVisible();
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

  await page.goto(`/projects/${projectId}/deliveries`);
  await signIn(page, user);
  await page
    .getByRole('row', { name: /order.paid/ })
    .getByRole('link')
    .click();
  await expect(page.getByText('Attempt 1: refused with 503')).toBeVisible();
  await expect(page.getByText(/^Next attempt/)).toBeVisible();
  // The first wait is 5 to 7.5 seconds.
  await expect(page.getByText('Attempt 2: accepted with 200')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Delivered',
  );
});
