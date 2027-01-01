import { HookFlow } from '@hookflow/sdk';
import type { Page } from '@playwright/test';
import { createOrganization, createProject, register } from '../account.ts';
import { API_URL } from '../stack.ts';
import { expect, signIn, test } from './fixtures.ts';

// One account for all, because the API limits how many one address can create.
let user: Awaited<ReturnType<typeof register>>;
// One worker, because each worker creates this account again.
test.describe.configure({ mode: 'default' });
let organizationId: string;
test.beforeAll(async () => {
  user = await register();
  organizationId = await createOrganization(user.token);
});

/** Signs in and opens a page of a new project. */
async function open(page: Page, path: string, url = 'https://example.com/a') {
  const project = await createProject(user.token, organizationId, url);
  await page.goto(`/projects/${project.projectId}${path}`);
  await signIn(page, user);
  const hookflow = new HookFlow({ apiKey: project.key, baseUrl: API_URL });
  return { ...project, hookflow };
}

test('an endpoint shows whether it works', async ({ page, receiver }) => {
  receiver.answer = (response) => response.writeHead(404).end();
  const { hookflow } = await open(page, '/endpoints', receiver.url);
  const row = page.getByRole('listitem').filter({ hasText: receiver.url });
  await expect(row).toContainText('No deliveries');
  await hookflow.sendEvent({ eventType: 'order.created', data: {} });
  await expect(row).toContainText('1 needs you');

  await row.getByRole('link').click();
  await expect(page.getByText('1 delivery needs you')).toBeVisible();
  await expect(page.getByRole('link', { name: 'order.created' })).toBeVisible();
  receiver.answer = (response) => response.end('ok');
  await page.getByRole('button', { name: 'Send 1 again' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /again/i })
    .click();
  await expect.poll(() => receiver.received.length).toBe(2);
  await expect(page.getByText('1 delivery needs you')).toBeHidden();
});

test('an endpoint is edited, disabled, enabled and deleted', async ({
  page,
  receiver,
}) => {
  const { hookflow } = await open(page, '/endpoints', receiver.url);
  await page.getByRole('link', { name: receiver.url }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Description').fill('Warehouse');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved')).toBeVisible();
  await expect(page.getByText('Warehouse', { exact: true })).toBeVisible();

  const confirm = page.getByRole('alertdialog');
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Disable endpoint' }).click();
  await confirm.getByRole('button', { name: 'Disable endpoint' }).click();
  await expect(page.getByText('Disabled.')).toBeVisible();
  await hookflow.sendEvent({ eventType: 'order.missed', data: {} });
  await page.getByRole('button', { name: 'Enable endpoint' }).click();
  await expect(page.getByText('Disabled.')).toBeHidden();
  await hookflow.sendEvent({ eventType: 'order.created', data: {} });
  await expect.poll(() => receiver.received.length).toBe(1);
  expect(receiver.received[0]!.body).toContain('order.created');

  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Delete endpoint' }).click();
  await confirm.getByRole('button', { name: 'Delete endpoint' }).click();
  await expect(page.getByText('Endpoint deleted')).toBeVisible();
  await expect(page.getByText('No endpoints yet')).toBeVisible();
});

test('a new secret is not lost by accident', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { secret: oldSecret } = await open(page, '/endpoints');
  await page.getByRole('link', { name: 'https://example.com/a' }).click();
  await page.getByRole('button', { name: 'Rotate secret' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Rotate secret' }).click();
  const secret = await dialog.getByText(/^whsec_/).innerText();
  expect(secret).not.toBe(oldSecret);

  const copy = dialog.getByRole('button', { name: 'Copy', exact: true });
  await expect(copy).toBeFocused();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog.getByText('You have not copied it yet')).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Close without copying' }),
  ).toBeVisible();
  await copy.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate('navigator.clipboard.readText()')).toBe(secret);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('The old secret also works until')).toBeVisible();
});

test('an API key can end on its own, or be revoked', async ({ page }) => {
  const { hookflow } = await open(page, '/api-keys');
  await page.getByRole('button', { name: 'Create API key' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Name').fill('Laptop');
  await form.getByRole('combobox', { name: 'Expires' }).click();
  await page.getByRole('option', { name: 'In 30 days' }).click();
  await form.getByRole('button', { name: 'Create API key' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await dialog.getByRole('button', { name: 'Close without copying' }).click();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Laptop' }),
  ).toContainText(/Expires in (29|30) days/);

  await page.getByRole('button', { name: 'Revoke Test' }).click();
  await dialog.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByRole('button', { name: 'Revoke Test' })).toBeHidden();
  await page.getByText('1 revoked or expired').click();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Test' }),
  ).toContainText('Revoked');
  await expect(
    hookflow.sendEvent({ eventType: 'order.created', data: {} }),
  ).rejects.toThrow();
});

test('a project is renamed, and deleted only by its name', async ({ page }) => {
  const { projectId, hookflow } = await open(page, '/settings');
  const name = page.getByLabel('Project name');
  const save = page.getByRole('button', { name: 'Save name' });
  await expect(name).toHaveValue('Orders');
  await expect(save).toBeDisabled();
  await name.fill('Shop orders');
  await save.click();
  await expect(page.getByText('Name saved')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Project: Shop orders' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Delete project' }).click();
  const dialog = page.getByRole('alertdialog');
  const remove = dialog.getByRole('button', { name: 'Delete project' });
  await dialog.getByRole('textbox').fill('Orders');
  await expect(remove).toBeDisabled();
  await dialog.getByRole('textbox').fill('Shop orders');
  await remove.click();
  await expect(page).toHaveURL('/projects');
  await expect(page.getByText('Shop orders was deleted')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop orders' })).toHaveCount(0);
  await expect(
    hookflow.sendEvent({ eventType: 'order.created', data: {} }),
  ).rejects.toThrow();
  await page.goto(`/projects/${projectId}`);
  await expect(page.getByText('This project does not exist')).toBeVisible();
});
