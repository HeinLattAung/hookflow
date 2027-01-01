import type { Page } from '@playwright/test';
import { createOrganization, createProject, register } from '../account.ts';
import { API_URL, DASHBOARD_URL } from '../stack.ts';
import { expect, signIn, test } from './fixtures.ts';

const ENDPOINT = 'https://example.com/hooks';

// One account for all, because the API limits how many one address can create.
let user: Awaited<ReturnType<typeof register>>;
// One worker, because each worker creates this account again.
test.describe.configure({ mode: 'default' });
test.beforeAll(async () => {
  user = await register('Aye Aye');
});

/** Signs in and opens the overview of a new project. */
async function open(page: Page, account = user) {
  const organizationId = await createOrganization(account.token);
  const { projectId } = await createProject(
    account.token,
    organizationId,
    ENDPOINT,
  );
  await page.goto(`/projects/${projectId}`);
  await signIn(page, account);
  await expect(page.getByText('Send your first webhook')).toBeVisible();
  return { projectId, organizationId, token: account.token };
}

test('the command menu opens pages, forms and events', async ({ page }) => {
  const { projectId } = await open(page);
  const input = page.getByRole('combobox', { name: 'Search pages' });

  await page.keyboard.press('ControlOrMeta+k');
  await expect(input).toBeFocused();
  await page.keyboard.type('fail');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/deliveries\?status=dead&latest=true$/);
  await expect(input).toBeHidden();

  await page.keyboard.press('ControlOrMeta+k');
  await input.fill('order.paid');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/events\?eventType=order\.paid$/);

  await page.keyboard.press('ControlOrMeta+k');
  await input.fill('no such thing');
  await expect(page.getByText('Nothing matches')).toBeVisible();
  await input.fill('add end');
  await page.keyboard.press('Enter');
  const form = page.getByRole('region', { name: 'Add endpoint' });
  await expect(form.getByLabel('URL')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(`/projects/${projectId}/endpoints`);
});

test('the switcher leads to another project', async ({ page }) => {
  // The switcher lists every project of the account.
  const { organizationId, token } = await open(page, await register());
  const other = await createProject(token, organizationId, ENDPOINT);
  await page.getByRole('button', { name: 'Project: Orders' }).click();
  const projects = page.getByRole('menuitem', { name: 'Orders' });
  await expect(projects).toHaveCount(2);
  await projects.and(page.locator(':not([aria-current])')).click();
  await expect(page).toHaveURL(`/projects/${other.projectId}`);
});

test('on a phone, the tabs and the menu reach every page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page);
  const tabs = page.getByRole('navigation', { name: 'Project' });
  for (const [link, name] of [
    ['Deliveries', 'Deliveries'],
    ['Endpoints', 'Your street'],
  ]) {
    const tab = tabs.getByRole('link', { name: link });
    await tab.click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(tab).toHaveAttribute('aria-current', 'page');
  }
  const more = page.getByRole('button', { name: 'More pages' });
  const menu = page.getByRole('dialog', { name: 'More pages' });
  for (const name of [
    'Events',
    'Replays',
    'API keys',
    'Settings',
    'Members',
    'Audit log',
  ]) {
    await more.click();
    await menu.getByRole('link', { name }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  }
  await more.click();
  await menu.getByRole('button', { name: 'Account: Aye Aye' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('a page that is not there says so', async ({ page }) => {
  const { projectId } = await open(page);
  const nothing = '01a2b06d-0000-7000-8000-000000000000';
  for (const [path, title] of [
    [`/projects/${projectId}/deliveries/${nothing}`, 'This delivery'],
    [`/projects/${projectId}/endpoints/${nothing}`, 'This endpoint'],
    [`/projects/${projectId}/events/not-an-id`, 'This event'],
    [`/projects/${nothing}`, 'This project'],
    ['/nowhere', 'This page'],
  ] as const) {
    await page.goto(path);
    await expect(
      page.getByRole('heading', { name: `${title} does not exist` }),
    ).toBeVisible();
  }
});

test('a page recovers from a failed request', async ({ page }) => {
  const { projectId } = await open(page);
  const endpoints = `${API_URL}/v1/projects/${projectId}/endpoints`;
  await page.route(endpoints, (route) => route.abort());
  await page.goto(`/projects/${projectId}/endpoints`);
  await expect(page.getByRole('status')).toHaveText('Loading');
  await expect(page.getByText('Cannot reach the API')).toBeVisible();
  await page.unroute(endpoints);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(ENDPOINT)).toBeVisible();
  await expect(page.getByText('Cannot reach the API')).toBeHidden();
});

test('a page that crashes keeps the navigation', async ({ page }) => {
  const { projectId } = await open(page);
  const events = `${API_URL}/v1/projects/${projectId}/events?`;
  await page.route(
    (url) => url.href.startsWith(events),
    (route) =>
      route.fulfill({
        json: { data: [{ id: '1' }], nextCursor: null },
        headers: { 'access-control-allow-origin': DASHBOARD_URL },
      }),
  );
  await page.getByRole('link', { name: 'Events' }).click();
  await expect(
    page.getByRole('heading', { name: 'This page stopped working' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Endpoints' }).click();
  await expect(page.getByText(ENDPOINT)).toBeVisible();
});

test('the old page stays until the next one is ready', async ({ page }) => {
  await open(page);
  for (const [link, name] of [
    ['Events', 'Events'],
    ['Deliveries', 'Deliveries'],
    ['Endpoints', 'Your street'],
    ['Events', 'Events'],
  ] as const) {
    // Watches from inside the page: a short gap is easy to miss from outside.
    const headings = await page.evaluate(
      async ([text, name]) => {
        const heading = () => document.querySelector('h1')?.textContent ?? null;
        const seen = [heading()];
        const link = [...document.querySelectorAll('nav a')].find(
          (item) => item.textContent === text,
        );
        (link as HTMLElement).click();
        while (seen.at(-1) !== name) {
          await new Promise(requestAnimationFrame);
          if (heading() !== seen.at(-1)) seen.push(heading());
        }
        return seen;
      },
      [link, name] as const,
    );
    expect(headings).toHaveLength(2);
  }
});
