import { HookFlow } from '@hookflow/sdk';
import type { Page } from '@playwright/test';
import axe from 'axe-core';
import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { API_URL } from '../stack.ts';
import { expect, signIn, test } from './fixtures.ts';

test.use({ hasTouch: true });

/** Rules of WCAG 2.2 AA and good practice that a program can check. */
async function problems(page: Page): Promise<string[]> {
  await page.evaluate(axe.source);
  return page.evaluate(async () => {
    const { axe } = window as unknown as { axe: typeof import('axe-core') };
    const { violations } = await axe.run({
      rules: { 'target-size': { enabled: true } },
    });
    return violations.flatMap(({ id, nodes }) =>
      nodes.map(({ html }) => `${id}: ${html.slice(0, 200)}`),
    );
  });
}

/** Links and controls that a finger can miss: less than 44 pixels high. */
const smallTargets = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a, button, input')]
      .filter(
        (element) =>
          element.checkVisibility({ visibilityProperty: true }) &&
          // The marks of a chart have a larger link beside them.
          element.tabIndex >= 0 &&
          element.getAttribute('href') !== '#content',
      )
      .filter((element) => {
        element.scrollIntoView({ block: 'center' });
        const { left, top, width, height } = element.getBoundingClientRect();
        const area = element.closest('label') ?? element;
        return ![-20, 20].every((distance) => {
          // Near its start, because the end of a long text is cut off.
          const x = left + Math.min(width, 40) / 2;
          const y = top + height / 2 + distance;
          return area.contains(document.elementFromPoint(x, y));
        });
      })
      .map((element) => element.outerHTML.slice(0, 200)),
  );

async function check(page: Page, path: string) {
  for (const [width, colorScheme] of [
    [375, 'light'],
    [1440, 'light'],
    [1440, 'dark'],
  ] as const) {
    const where = `${path} at ${width}, ${colorScheme}`;
    // Without motion, no colour is measured on its way to another one.
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 812 });
    expect.soft(await problems(page), where).toEqual([]);
    if (width > 375) continue;
    const pageWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect.soft(pageWidth, where).toBe(width);
    expect.soft(await smallTargets(page), where).toEqual([]);
  }
}

test('the public pages are accessible', async ({ page }) => {
  for (const path of ['/', '/login', '/register', '/nothing-here']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await check(page, path);
  }
});

test('every page is accessible and fits on a phone', async ({ page }) => {
  test.setTimeout(90_000);
  const user = await register();
  const organizationId = await createOrganization(user.token);
  const url = `https://example.com/${'long-path/'.repeat(30)}`;
  const { projectId, key } = await createProject(
    user.token,
    organizationId,
    url,
  );
  const hookflow = new HookFlow({ apiKey: key, baseUrl: API_URL });
  const { eventId } = await hookflow.sendEvent({
    eventType: `order.${'very_long_'.repeat(9)}name`,
    data: { note: 'without-a-space'.repeat(40) },
  });
  const { data: deliveries } = await call<{
    data: { id: string; endpointId: string }[];
  }>('GET', `/v1/projects/${projectId}/deliveries`, user.token);
  await page.goto('/projects');
  await signIn(page, user);
  await expect(page.getByRole('heading', { name: 'Test shop' })).toBeVisible();
  await check(page, '/projects');
  await page.setViewportSize({ width: 375, height: 812 });
  for (const [path, heading] of [
    ['', 'Deliveries over time'],
    ['/events', 'Events'],
    ['/deliveries', 'Deliveries'],
    [`/events/${eventId}`, 'Data'],
    [`/deliveries/${deliveries[0]!.id}`, 'What HookFlow sends'],
    [`/deliveries/${eventId}`, 'This delivery does not exist'],
    ['/replays', 'Replays'],
    ['/endpoints', 'Endpoints'],
    [`/endpoints/${deliveries[0]!.endpointId}`, 'Signing secret'],
    ['/api-keys', 'API keys'],
    ['/settings', 'Settings'],
    ['/members', 'What each role can do'],
    ['/audit-log', 'Audit log'],
  ] as const) {
    await page.goto(`/projects/${projectId}${path}`);
    await expect(
      page.getByRole('heading', { name: heading, exact: true }),
    ).toBeVisible();
    await page.waitForLoadState('networkidle');
    await check(page, path);
  }
});
