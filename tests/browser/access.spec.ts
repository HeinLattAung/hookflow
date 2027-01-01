import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { API_URL } from '../stack.ts';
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

test('leaving a page while the session is renewed does not sign out', async ({
  page,
  context,
}) => {
  const user = await register();
  await createOrganization(user.token);
  await page.goto('/login');
  await signIn(page, user);
  const heading = page.getByRole('heading', { name: 'Test shop' });
  await expect(heading).toBeVisible();

  // The API answers, but the browser has gone and never stores the new cookie.
  const refresh = '**/v1/auth/refresh';
  let lost = 0;
  await page.route(refresh, async (route) => {
    const cookies = await context.cookies(`${API_URL}/v1/auth`);
    expect((await route.fetch()).status()).toBe(200);
    await context.addCookies(cookies);
    lost++;
    await route.abort();
  });
  await page.reload();
  await expect.poll(() => lost).toBeGreaterThan(0);
  await page.unrouteAll({ behavior: 'wait' });
  await page.reload();
  await expect(heading).toBeVisible();
});

test('signing in works before the scripts have loaded, and never leads to another site', async ({
  page,
}) => {
  const user = await register();
  let load = () => {};
  const loading = new Promise<void>((resolve) => (load = resolve));
  await page.route('**/*.js', async (route) => {
    await loading;
    await route.continue();
  });
  const path = '/login?next=/.//example.com';
  await page.goto(path, { waitUntil: 'commit' });
  await signIn(page, user);
  await page.waitForTimeout(300);
  // The password must not get into the address, the history or a log.
  await expect(page).toHaveURL(path);
  load();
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
