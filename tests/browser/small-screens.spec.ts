import { HookFlow } from '@hookflow/sdk';
import type { Locator, Page } from '@playwright/test';
import { createOrganization, createProject, register } from '../account.ts';
import { API_URL } from '../stack.ts';
import { expect, signIn, test } from './fixtures.ts';

// What only goes wrong where there is little room. The sizes are of a phone,
// the same one on its side, and a tablet.
const PHONE = { width: 390, height: 780 };
const SIDEWAYS = { width: 844, height: 390 };
const TABLET = { width: 768, height: 1024 };
const LONG_TYPE =
  'billing.subscription.trial_period_will_end_soon.notification';

test.use({ hasTouch: true });
// In one worker: each would create an account, and an address may create 20.
test.describe.configure({ mode: 'default' });

let user: Awaited<ReturnType<typeof register>>;
let project: string;
test.beforeAll(async () => {
  user = await register();
  const organizationId = await createOrganization(user.token);
  // Nobody listens at this port, and the answer 404 is not needed here.
  const { projectId, key } = await createProject(
    user.token,
    organizationId,
    'http://localhost:9/a/very/long/path/that/only/a/program/writes/warehouse',
  );
  project = `/projects/${projectId}`;
  const hookflow = new HookFlow({ apiKey: key, baseUrl: API_URL });
  for (let count = 0; count < 30; count++) {
    await hookflow.sendEvent({ eventType: LONG_TYPE, data: {} });
  }
});

async function open(page: Page, path = '') {
  await page.goto(project + path);
  await signIn(page, user);
}

/** The parts of a text that are broken over two lines. */
const brokenParts = (text: Locator, before: string) =>
  text.evaluate((element, before) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const broken: string[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      for (const match of node.data.matchAll(new RegExp(before, 'g'))) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const lines = [...range.getClientRects()].map(({ top }) => top);
        if (new Set(lines).size > 1) broken.push(match[0]);
      }
    }
    return broken;
  }, before);

test('long names break between their parts, not inside a word', async ({
  page,
}) => {
  await open(page, '/events');
  await page.getByText(LONG_TYPE).first().click();
  const title = page.getByRole('heading', { name: LONG_TYPE });
  for (const width of [320, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(title).toBeVisible();
    expect(await brokenParts(title, '[a-z]+'), `${width}`).toEqual([]);
  }
  await page.goto(`${project}/endpoints`);
  const url = page.getByRole('link', { name: /^http:\/\/ ?localhost:9/ });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(url).toBeVisible();
    expect(await brokenParts(url, '[a-z]+'), `${width}`).toEqual([]);
  }
  await expect(page.getByText('30 waiting')).toBeVisible();
});

test('the timetable names its lanes and stays in its place', async ({
  page,
}) => {
  await page.setViewportSize(TABLET);
  await open(page);
  // The sign of the shop, and the end of an address that is too long.
  const lane = page.getByTitle('http://localhost:9');
  await expect(lane.getByText('Warehouse', { exact: true })).toBeVisible();
  await expect(lane.getByText('/warehouse')).toBeVisible();

  await page.setViewportSize(PHONE);
  const marks = page.locator('div[data-marks]').first();
  const top = async () => (await marks.boundingBox())!.y;
  const before = await top();
  const { x, y, width } = (await marks.boundingBox())!;
  // Above the routes: each is a link, and one may be at the edge just now.
  await page.touchscreen.tap(x + width - 4, y + 4);
  await expect(page.getByText(/30 waiting/).first()).toBeVisible();
  await expect(page.getByText('Pick a time to see its numbers')).toBeHidden();
  expect(await top()).toBe(before);
});

test('a phone shows the failures of both tables without swiping', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await page.getByRole('button', { name: 'Show as table' }).click();
  const heads = page.getByRole('columnheader', { name: 'Failed' });
  await expect(heads).toHaveCount(2);
  for (const head of await heads.all()) {
    const { x, width } = (await head.boundingBox())!;
    expect(x + width).toBeLessThanOrEqual(PHONE.width);
  }
});

test('the marks of the last hour are not cut at the edge', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  const lane = page.locator('div[data-marks]').first();
  await expect(lane).toBeVisible();
  const outside = await lane.evaluate((element) => {
    const edge = element.getBoundingClientRect();
    return [...element.querySelectorAll('a span')].filter((mark) => {
      const { left, right } = mark.getBoundingClientRect();
      return left < edge.left - 1 || right > edge.right + 1;
    }).length;
  });
  expect(outside).toBe(0);
});

test('the top bar stays while a long list scrolls', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, '/deliveries');
  const rows = page.getByRole('group', { name: 'Deliveries' });
  await rows.getByRole('link').nth(20).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 800);
  await expect.poll(() => page.evaluate('scrollY')).toBeGreaterThan(300);
  const menu = page.getByRole('button', { name: 'More pages' });
  await expect(menu).toBeInViewport();
  // The day follows below the bar, not behind it.
  const bar = (await page.getByRole('banner').boundingBox())!;
  const day = (await rows.getByText('Today').boundingBox())!;
  expect(day.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  await menu.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  // The dialog covers the bar.
  await expect(menu.click({ timeout: 500 })).rejects.toThrow();
});

test('on its side, a phone scrolls the filters away', async ({ page }) => {
  await page.setViewportSize(SIDEWAYS);
  await open(page, '/deliveries');
  const rows = page.getByRole('group', { name: 'Deliveries' });
  await rows.getByRole('link').first().hover();
  await page.mouse.wheel(0, 600);
  await expect(
    page.getByRole('button', { name: 'Failed' }),
  ).not.toBeInViewport();
  const seen = await rows.getByRole('link').evaluateAll(
    (links) =>
      links.filter((link) => {
        const { top, bottom } = link.getBoundingClientRect();
        return top >= 0 && bottom <= innerHeight;
      }).length,
  );
  expect(seen).toBeGreaterThanOrEqual(4);
});

test('the buttons of a dialog stay above the keyboard of a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await open(page, '/endpoints');
  await page.getByRole('main').getByRole('link').first().click();
  await page.getByRole('button', { name: 'Edit' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit endpoint' });
  await expect(dialog).toBeVisible();
  // It must not be covered while it is being filled in.
  await page.keyboard.press('ControlOrMeta+k');
  await expect(
    page.getByRole('combobox', { name: 'Search pages' }),
  ).toBeHidden();
  const add = dialog.getByRole('button', { name: 'Save changes' });
  await expect(add).toBeInViewport({ ratio: 1 });
  // It is moving while it opens.
  await dialog.evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
  const last = dialog.getByLabel('Description');
  await last.focus();
  const field = (await last.boundingBox())!;
  expect(field.y + field.height).toBeLessThan((await add.boundingBox())!.y);
});

test('a wrong value is explained below its field', async ({ page }) => {
  await open(page, '/endpoints?new=true');
  const url = page.getByRole('textbox', { name: 'URL' });
  await url.fill('ftp://example.com');
  await url.press('Enter');
  await expect(url).toHaveAccessibleDescription(
    'Must be a full address that starts with https:// or http://',
  );
  await expect(url).toHaveAttribute('aria-invalid', 'true');
  await expect(url).toBeFocused();

  await page.goto('/projects');
  await page.getByRole('button', { name: 'New organization' }).click();
  const names = page
    .getByRole('region', { name: 'New organization' })
    .getByRole('textbox');
  await names.nth(0).fill('  ');
  await names.nth(1).fill('Orders');
  await names.nth(1).press('Enter');
  await expect(names.nth(0)).toHaveAccessibleDescription('Must not be empty');
  await expect(names.nth(0)).toBeFocused();
  await expect(names.nth(1)).not.toHaveAttribute('aria-invalid');
});

test('the navigation does not move when the project arrives', async ({
  page,
}) => {
  await open(page, '/settings');
  await expect(page.getByLabel('Project name')).toBeVisible();
  const link = page.getByRole('link', { name: 'Overview' });
  const after = await link.boundingBox();
  let go = () => undefined as void;
  const held = new Promise<void>((resolve) => (go = resolve));
  await page.route('**/v1/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  await expect(link).toBeVisible();
  expect(await link.boundingBox()).toEqual(after);
  go();
  await page.unrouteAll({ behavior: 'wait' });
});
