import { expect, test } from '@playwright/test';
import { attack, expectHeaders } from '../browser/attack.ts';
import { problems } from '../browser/axe.ts';

test('nothing on the page needs the API or an account', async ({
  page,
  baseURL,
}) => {
  const foreign: string[] = [];
  const failed: string[] = [];
  const refused: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) {
      refused.push(message.text());
    }
  });
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL!)) foreign.push(request.url());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(response.url());
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  const links = await page
    .getByRole('link')
    .evaluateAll((all) => all.map((link) => link.getAttribute('href')));
  expect(links.length).toBeGreaterThan(4);
  for (const link of links) {
    expect(link).toMatch(
      /^(\/|#demo|https:\/\/github\.com\/HeinLattAung\/hookflow.*)$/,
    );
  }
  await page.getByRole('button', { name: 'Close Night Shop' }).click();
  await expect(page.getByText('Nobody answered. The next')).toBeVisible();
  expect(foreign).toEqual([]);
  expect(failed).toEqual([]);
  expect(refused).toEqual([]);
});

test('injected scripts do not run', async ({ page, request }) => {
  const headers = (await request.get('/')).headers();
  expectHeaders(headers);
  // In the header, because Vercel ignores changes to the finished pages.
  expect(headers['content-security-policy']).toMatch(
    /script-src 'self' 'sha256-[^;]+$/,
  );
  expect(headers['content-security-policy']).not.toMatch(
    /script-src[^;]*unsafe/,
  );
  await attack(page, '/', async () => {
    await page.getByRole('button', { name: 'Close Night Shop' }).click();
    await expect(page.getByText('Nobody answered. The next')).toBeVisible();
  });
});

test('the recording is there', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Watch the demo' }).click();
  const video = page.getByLabel('Recording of the dashboard');
  await expect(video).toBeInViewport();
  await expect(video).toHaveJSProperty('muted', false);
  for (const name of ['src', 'poster']) {
    const response = await request.get((await video.getAttribute(name))!);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toMatch(/^(video|image)\//);
  }
});

test('pages that need the API lead back to the first page', async ({
  page,
}) => {
  for (const path of ['/login?next=/x', '/register', '/projects/a/events']) {
    await page.goto(path);
    expect(new URL(page.url()).pathname).toBe('/');
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`it is accessible and fits in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      expect(await problems(page), `${width}`).toEqual([]);
      const overflow = 'document.documentElement.scrollWidth - innerWidth';
      expect(await page.evaluate(overflow), `${width}`).toBe(0);
    }
  });
}
