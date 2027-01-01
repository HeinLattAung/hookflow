// Fails when HookFlow gets heavier or slower. The limits are a little above what
// was measured, see docs/architecture/performance.md. When something gets faster,
// lower its limit, so that it stays fast.
import type { Page } from '@playwright/test';
import { expect, signIn, test } from '../browser/fixtures.ts';
import { API_URL } from '../stack.ts';
import type { Sample } from './global-setup.ts';
import { frames, watch } from './measure.ts';

const { user, projectId, key } = JSON.parse(
  process.env.SPEED_SAMPLE!,
) as Sample;
const project = `/projects/${projectId}`;
/** Shared computers are too slow and uneven to say anything about time. */
const COUNT_TIME = !process.env.CI;

type Numbers = Record<string, number>;

function check(name: string, measured: Numbers, limits: Numbers) {
  const line = Object.entries(measured).map(([key, value]) =>
    limits[key] === undefined
      ? `${key} ${value}`
      : `${key} ${value}/${limits[key]}`,
  );
  console.log(`     ${name}: ${line.join(', ')}`);
  for (const [key, limit] of Object.entries(limits)) {
    const isTime = /ms|%/.test(key);
    if (isTime && !COUNT_TIME) continue;
    expect.soft(measured[key], `${name}: ${key}`).toBeLessThanOrEqual(limit);
  }
}

type Pick = (sorted: number[]) => number;

/** Measures several times and picks one value for each number. */
async function repeat(
  times: number,
  pick: Pick,
  measure: () => Promise<Numbers>,
): Promise<Numbers> {
  const runs: Numbers[] = [];
  for (let i = 0; i < times; i++) runs.push(await measure());
  return Object.fromEntries(
    Object.keys(runs[0]!).map((key) => [
      key,
      pick(runs.map((run) => run[key]!).sort((a, b) => a - b)),
    ]),
  );
}
const middle: Pick = (sorted) => sorted[Math.floor(sorted.length / 2)]!;
/** One stutter is what people notice, so an average would hide it. */
const worst: Pick = (sorted) => sorted.at(-1)!;

const firstRow = (page: Page) => page.locator('[id^=row-]').first();
const firstEndpoint = (page: Page) =>
  page.getByText('Typical response').first();

test('pages are light and load fast on a slow connection', async ({ page }) => {
  test.setTimeout(120_000);
  const browser = await watch(page);
  const heading = page.getByRole('heading', { level: 1 }).first();
  const load = (path: string, ready = heading) =>
    repeat(3, middle, () => browser.load(path, () => ready.waitFor()));

  check('first page', await load('/'), {
    'all KB': 262,
    'script KB': 182,
    'largest ms': 1000,
    shift: 0.02,
  });
  check('sign in', await load('/login'), {
    'all KB': 230,
    'script KB': 170,
    'ready ms': 1900,
    shift: 0.02,
  });
  await page.goto(project);
  await signIn(page, user);
  await firstEndpoint(page).waitFor();
  const app = {
    'all KB': 470,
    'first scripts KB': 315,
    // With what comes later: dialogs, messages and the code of other pages.
    'script KB': 365,
    'ready ms': 3000,
    shift: 0.05,
  };
  check('overview', await load(project, firstEndpoint(page)), app);
  check('deliveries', await load(`${project}/deliveries`, firstRow(page)), app);
});

test('nothing stutters on a computer four times slower', async ({ page }) => {
  test.setTimeout(120_000);
  await watch(page);
  const smooth = { 'late %': 10, 'longest ms': 60, 'answer ms': 80 };

  // First the meter itself: it must notice a page that stands still.
  await page.goto('/');
  const stutter = await frames(page, () =>
    page.evaluate(() => {
      const start = performance.now();
      while (performance.now() - start < 150);
    }),
  );
  expect(stutter['longest ms']).toBeGreaterThan(75);

  const opening = async () => {
    await page.goto('about:blank');
    await page.goto('/', { waitUntil: 'commit' });
    await page.getByRole('button', { name: 'Close Night Shop' }).waitFor();
    return frames(page, () => page.waitForTimeout(1200));
  };
  check('first page draws its route', await repeat(3, worst, opening), smooth);

  const breaking = () =>
    frames(page, async () => {
      await page.getByRole('button', { name: 'Close Night Shop' }).click();
      await page.waitForTimeout(2000);
    });
  check('the courier flies', await breaking(), smooth);

  await page.goto(`${project}/deliveries`);
  await signIn(page, user);
  await firstRow(page).waitFor();
  const rows = page.locator('[id^=row-]');
  const add = () =>
    frames(page, async () => {
      const newest = await rows.first().getAttribute('id');
      const response = await fetch(`${API_URL}/v1/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: '{"eventType":"order.paid","data":{}}',
      });
      expect(response.status).toBe(202);
      await expect(rows.first()).not.toHaveAttribute('id', newest!);
    });
  check('new rows', await repeat(2, worst, add), smooth);
  while ((await rows.count()) < 200) {
    const before = await rows.count();
    await page.getByRole('button', { name: 'Show older' }).click();
    await expect.poll(() => rows.count()).toBeGreaterThan(before);
  }
  await page.mouse.move(300, 500);
  const scroll = () =>
    frames(page, async () => {
      for (let i = 0; i < 20; i++) {
        await page.mouse.wheel(0, 200);
        await page.waitForTimeout(16);
      }
    });
  check('scrolling 200 rows', await repeat(3, worst, scroll), smooth);

  let row = 0;
  const open = () =>
    frames(page, async () => {
      await rows.nth(++row).click();
      await expect(rows.nth(row)).toHaveAttribute('aria-current', 'true');
      await page.getByText('What HookFlow sends').waitFor();
    });
  check('opening a delivery', await repeat(6, worst, open), smooth);

  const menu = async () => {
    const result = await frames(page, async () => {
      await page.keyboard.press('ControlOrMeta+k');
      await page.getByRole('dialog').waitFor();
    });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    return result;
  };
  check('command menu', await repeat(3, worst, menu), smooth);

  await page.setViewportSize({ width: 375, height: 812 });
  const phoneMenu = () =>
    frames(page, async () => {
      await page.getByRole('button', { name: 'More pages' }).click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: 'Close' }).click();
    });
  check('phone menu', await repeat(3, worst, phoneMenu), smooth);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.goto('/design');
  const parts = {
    menu: 'More',
    dialog: 'Open a dialog',
    message: 'It worked',
  };
  for (const [part, name] of Object.entries(parts)) {
    // The first time also loads its script.
    const use = () =>
      frames(page, async () => {
        await page.getByRole('button', { name, exact: true }).click();
        await page.waitForTimeout(300);
        await page.keyboard.press('Escape');
      });
    await use();
    check(part, await repeat(3, worst, use), smooth);
  }
});

test('the API answers the dashboard quickly', async () => {
  const limits: Record<string, number> = {
    'analytics?range=24h': 30,
    'analytics?range=30d': 30,
    'analytics/open-failures': 20,
    deliveries: 20,
    events: 20,
    endpoints: 20,
  };
  for (const [path, limit] of Object.entries(limits)) {
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      const response = await fetch(
        `${API_URL}/v1/projects/${projectId}/${path}`,
        { headers: { Authorization: `Bearer ${user.token}` } },
      );
      await response.text();
      expect(response.status).toBe(200);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const round = (time = 0) => Number(time.toFixed(1));
    check(
      path,
      { 'median ms': round(times[10]), '95% ms': round(times[18]) },
      { '95% ms': limit },
    );
  }
});
