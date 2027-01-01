import { createOrganization, createProject, register } from '../account.ts';
import { attack, expectHeaders } from './attack.ts';
import { expect, signIn, test } from './fixtures.ts';

test.use({ mayRefuse: true });

test('scripts injected into the first page do not run', async ({ page }) => {
  await attack(page, '/', async () => {
    await page.getByRole('button', { name: 'Close Night Shop' }).click();
    await expect(page.getByText('Nobody answered. The next')).toBeVisible();
  });
});

test('scripts injected into the app do not run', async ({ page, receiver }) => {
  const user = await register();
  const organizationId = await createOrganization(user.token);
  const { projectId } = await createProject(
    user.token,
    organizationId,
    receiver.url,
  );
  await page.goto('/login');
  await signIn(page, user);
  await expect(page).toHaveURL(/projects/);
  const path = `/projects/${projectId}/endpoints`;
  await attack(page, path, async () => {
    await expect(page.getByText(receiver.url).first()).toBeVisible();
  });
});

test('every page has its own nonce and all protections', async ({
  request,
}) => {
  const nonces = new Set<string>();
  for (const path of ['/', '/', '/login', '/projects', '/not-a-page']) {
    const response = await request.get(path);
    const headers = response.headers();
    expectHeaders(headers);
    const scripts =
      headers['content-security-policy']!.match(/script-src ([^;]*)/)![1]!;
    expect(scripts).not.toContain('unsafe');
    nonces.add(scripts.match(/'nonce-([^']{22,})'/)![1]!);
  }
  expect(nonces.size).toBe(5);
});

test('the browser features HookFlow does not use are off', async ({ page }) => {
  await page.goto('/');
  const allowed = await page.evaluate(() => {
    const { featurePolicy } = document as unknown as {
      featurePolicy: { allowsFeature: (name: string) => boolean };
    };
    return Object.fromEntries(
      ['camera', 'microphone', 'geolocation', 'payment', 'clipboard-write'].map(
        (name) => [name, featurePolicy.allowsFeature(name)],
      ),
    );
  });
  expect(allowed).toEqual({
    camera: false,
    microphone: false,
    geolocation: false,
    payment: false,
    'clipboard-write': true,
  });
});
