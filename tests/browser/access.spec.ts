import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { expect, signIn, test } from './fixtures.ts';

test('a session survives a reload and ends in every tab', async ({
  page,
  context,
}) => {
  const user = await register();
  await createOrganization(user.token);
  await page.goto('/projects');
  await expect(page).toHaveURL('/login?next=%2Fprojects');
  await signIn(page, { ...user, password: 'wrong password' });
  await expect(page.getByText('Wrong email or password')).toBeVisible();
  await signIn(page, user);
  await expect(page.getByRole('heading', { name: 'Test shop' })).toBeVisible();

  // Each refresh token works once, so this fails if the tabs do not take turns.
  const tabs = [page, await context.newPage(), await context.newPage()];
  await Promise.all(tabs.map((tab) => tab.goto('/projects')));
  for (const tab of tabs) {
    await expect(tab.getByRole('heading', { name: 'Test shop' })).toBeVisible();
  }

  await page.getByRole('button', { name: /^Account/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  for (const tab of tabs) await expect(tab).toHaveURL(/\/login/);
  await page.goto('/projects');
  await expect(page).toHaveURL(/\/login/);
});

test('signing in never leads to another site', async ({ page }) => {
  const user = await register();
  await page.goto('/login?next=/.//example.com');
  await signIn(page, user);
  await expect(page).toHaveURL('/projects');
});

test('a viewer sees everything but can change nothing', async ({ page }) => {
  const owner = await register();
  const organizationId = await createOrganization(owner.token);
  const url = 'http://127.0.0.1:1/';
  const { projectId } = await createProject(owner.token, organizationId, url);
  const viewer = await register('Viewer');
  await page.goto(`/projects/${projectId}/endpoints`);
  await signIn(page, viewer);
  await expect(page.getByText('This project does not exist')).toBeVisible();

  const members = `/v1/organizations/${organizationId}/members`;
  await call('POST', members, owner.token, {
    email: viewer.email,
    role: 'viewer',
  });
  await page.reload();
  await expect(page.getByText(url)).toBeVisible();
  const change = page
    .getByRole('main')
    .getByRole('button', { name: /add|edit|more|rotate|save|delete/i });
  await expect(change).toHaveCount(0);
  await page.getByRole('link', { name: url }).click();
  await expect(
    page.getByRole('heading', { name: 'Signing secret' }),
  ).toBeVisible();
  await expect(change).toHaveCount(0);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByText('Only admins and owners')).toBeVisible();
  await expect(change).toHaveCount(0);
  // The names of keys are no secret, but only admins manage them.
  await page.getByRole('link', { name: 'API keys' }).click();
  await expect(page.getByRole('listitem').getByText('Test')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  await page.getByRole('link', { name: 'Audit log' }).click();
  await expect(page.getByText('Only admins and owners')).toBeVisible();
  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByText('a key from an admin')).toBeVisible();
  await expect(page.getByText(/^curl/)).toBeVisible();
});
