// Records the demo in docs/media: pnpm demo:record. Needs ffmpeg.
// Everything in it really happens, except the day of invented history and the
// sample on the first page.
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { HookFlow } from '@hookflow/sdk';
import { chromium, type Page } from '@playwright/test';
import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { startReceiver } from '../receiver.ts';
import { API_URL, DASHBOARD_URL, startStack } from '../stack.ts';
import { addHistory } from './history.ts';
import { addPointer, startRecorder } from './recorder.ts';

const media = resolve(import.meta.dirname, '../../docs/media');
const frames = resolve(import.meta.dirname, '../test-results/demo');
const viewport = { width: 1280, height: 800 };

const stack = await startStack({ dashboard: true });
const receiver = await startReceiver();
const browser = await chromium.launch();
try {
  const user = await register('Aye Aye');
  const organizationId = await createOrganization(user.token);
  const project = await createProject(
    user.token,
    organizationId,
    `${receiver.url}/warehouse`,
  );
  const projectPath = `/v1/projects/${project.projectId}`;
  await call('POST', `${projectPath}/endpoints`, user.token, {
    url: `${receiver.url}/email`,
    subscribedEvents: ['order.paid', 'user.created'],
  });
  const endpoints = await call<{ id: string }[]>(
    'GET',
    `${projectPath}/endpoints`,
    user.token,
  );
  await addHistory(
    stack.prisma,
    project.projectId,
    endpoints.map(({ id }) => id),
  );
  // So that only the failure of the demo needs attention.
  const clean = async () => {
    await call('POST', `${projectPath}/replays`, user.token, {});
    await sleep(3000);
  };
  await clean();
  const hookflow = new HookFlow({ apiKey: project.key, baseUrl: API_URL });

  const signedIn = async (options = {}) => {
    const context = await browser.newContext({ viewport, ...options });
    const tab = await context.newPage();
    await tab.addInitScript(addPointer);
    await tab.goto(`${DASHBOARD_URL}/projects/${project.projectId}`);
    await tab.getByLabel('Email').fill(user.email);
    await tab.getByLabel('Password').fill(user.password);
    await tab.getByRole('button', { name: 'Sign in' }).click();
    await tab.getByText('Typical response').first().waitFor();
    return tab;
  };

  // One that arrived late has the most interesting route.
  const late = await stack.prisma.eventDelivery.findFirstOrThrow({
    where: { projectId: project.projectId, status: 'succeeded' },
    orderBy: [{ attemptCount: 'desc' }, { createdAt: 'desc' }],
  });
  const latePage = `${DASHBOARD_URL}/projects/${project.projectId}/deliveries/${late.id}`;
  const save = async (tab: Page, name: string) => {
    await tab.waitForLoadState('networkidle');
    // The first page draws its route for about a second.
    await sleep(1500);
    await tab.screenshot({ path: resolve(media, `${name}.png`) });
  };
  // The overview is shown while a shop is closed.
  receiver.answer = (response) =>
    response.writeHead(404).end('Cannot POST /webhooks/warehouse');
  await hookflow.sendEvent({
    eventType: 'order.created',
    data: { orderId: 'ord_2040', total: 35 },
  });
  await sleep(3000);
  for (const colorScheme of ['light', 'dark'] as const) {
    const tab = await signedIn({ colorScheme, deviceScaleFactor: 2 });
    await save(tab, `overview-${colorScheme}`);
    await tab.goto(latePage);
    await tab.getByText('What HookFlow sends').waitFor();
    await save(tab, `delivery-${colorScheme}`);
    if (colorScheme === 'light') {
      await tab.goto(DASHBOARD_URL);
      await save(tab, 'public-page');
      await tab.setViewportSize({ width: 390, height: 844 });
      await tab.goto(latePage);
      await tab.getByText('What HookFlow sends').waitFor();
      await save(tab, 'delivery-phone');
    }
    await tab.context().close();
  }
  receiver.answer = (response) => response.end('ok');
  await clean();

  const page = await signedIn({ colorScheme: 'light' });
  await page.goto(DASHBOARD_URL);
  await page.waitForLoadState('networkidle');
  // So that the whole street and the button below it fit into the picture.
  await page.evaluate(() => {
    document.body.style.zoom = '0.72';
    // Its height follows the window, which the zoom does not change.
    const street = document.querySelector<SVGElement>('svg:has(.flies)')!;
    street.style.height = `${innerWidth / 0.72 / 3}px`;
  });
  const video = await startRecorder(page, frames);
  const openNewest = () =>
    video.click(
      page
        .getByRole('group', { name: 'Deliveries', exact: true })
        .getByRole('link')
        .first(),
    );

  await video.card(
    'HookFlow',
    'Delivers webhooks, and loses none when something breaks.\nThis is the real app, with one day of invented history.',
    4000,
  );
  // The sample on the first page explains the idea. After it, all is real.
  await video.say('First the idea. Every receiver is a shop on a street.');
  await video.click(page.getByRole('button', { name: 'Close Night Shop' }));
  await video.say('This one is closed, so nobody takes the webhook.', 3400);
  await video.say('HookFlow waits, and knocks again.', 2200);
  await video.click(page.getByRole('button', { name: 'Open Night Shop' }));
  await page.getByText('Delivered at attempt').waitFor();
  await video.say('Open again, and the webhook is delivered.', 2600);

  await page.goto(`${DASHBOARD_URL}/projects/${project.projectId}`);
  await page.getByText('Typical response').first().waitFor();
  await video.say(
    'Now the real app. A shop sends events. HookFlow signs them and delivers them.',
  );

  receiver.answer = (response) =>
    response.writeHead(404).end('Cannot POST /webhooks/warehouse');
  await video.say(
    "Now the warehouse's server breaks. It answers every webhook with 404.",
  );
  await hookflow.sendEvent({
    eventType: 'order.created',
    data: { orderId: 'ord_2041', total: 49.9 },
  });
  const failures = page.getByRole('link', { name: 'See the failures' });
  await failures.waitFor();
  await video.say('The dashboard shows that someone must act.', 2200);
  await video.click(failures);
  await openNewest();
  await page.getByText('Refused with 404').first().waitFor();
  await video.say('Every attempt is recorded, with the answer that came back.');

  receiver.answer = (response) => response.end('ok');
  await video.say('They fix their server. One click sends the webhook again.');
  await video.click(
    page.getByRole('button', { name: 'Send again', exact: true }),
  );
  await page.getByText('Accepted with 200').waitFor();
  await video.say('Delivered.', 2000);

  // The receiver gets the webhook, but the worker dies before the answer.
  receiver.answer = (response) =>
    void setTimeout(() => response.end('ok'), 9000);
  const before = receiver.received.length;
  await video.click(
    page.getByRole('link', { name: 'Deliveries', exact: true }),
  );
  await video.say(
    'Now a harder case: our own worker dies in the middle of a delivery.',
  );
  await hookflow.sendEvent({
    eventType: 'order.created',
    data: { orderId: 'ord_2042', total: 120 },
  });
  while (receiver.received.length === before) await sleep(20);
  await stack.crashWorker();
  receiver.answer = (response) => response.end('ok');
  await page
    .getByRole('link', { name: /Sending/ })
    .first()
    .waitFor();
  await openNewest();
  await page
    .getByRole('heading', { level: 2, name: /^On its way to/ })
    .waitFor();
  await video.say(
    'kill -9. The webhook was sent, but nobody is left to save the answer.',
  );
  await video.say(
    'A new worker starts. It waits until the claim of the dead one runs out. (20 times faster)',
    1500,
  );
  video.setSpeed(20);
  await page
    .getByText('HookFlow was interrupted')
    .first()
    .waitFor({ timeout: 120_000 });
  video.setSpeed(1);
  await video.say('Found. The result is unknown, so HookFlow sends it again.');
  await page.getByText('Accepted with 200').waitFor({ timeout: 20_000 });
  const copies = receiver.received
    .slice(before)
    .map(({ headers }) => headers['x-hookflow-event-id']);
  if (copies.length !== 2 || copies[0] !== copies[1]) {
    throw new Error(`Expected the same event twice, got: ${copies.join()}`);
  }
  await video.say(
    'Delivered. The receiver got it twice, with the same event ID, so it can ignore the copy.',
  );
  await video.card(
    '16,001 events. 0 lost.',
    'The load test sends 400 events a second and kills the worker halfway.\n4 arrived twice. That is the price of never losing one.',
    5500,
  );
  await video.save(resolve(media, 'demo'));
} finally {
  await browser.close();
  receiver.stop();
  await stack.stop();
}
