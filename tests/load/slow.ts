// Checks that endpoints which never answer do not delay the others.
//
//   pnpm test:slow
//
// One customer has 30 endpoints that accept the connection and stay silent, and
// a backlog for them. Meanwhile two others send normal events: one whose endpoint
// has answered before, and one whose endpoint the worker sees for the first time.
import { setTimeout as sleep } from 'node:timers/promises';
import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { startReceiver } from '../receiver.ts';
import { API_URL, startStack } from '../stack.ts';

const SILENT_ENDPOINTS = 30;
const BACKLOG = 20;
const SECONDS = 25;
/**
 * Allowed waits before the first attempt, in milliseconds. A new endpoint may
 * have to wait once until a silent attempt ends, which takes 10 seconds. How
 * many deliveries that holds up is luck, so its limits are the median and the
 * longest wait.
 */
const LIMITS = {
  known: { p95: 1000, max: 2000 },
  new: { p50: 2000, max: 15_000 },
};

const stack = await startStack();
const silent = await startReceiver();
silent.answer = () => undefined;
const healthy = await startReceiver();
let failed = true;

try {
  const { token } = await register();
  const organizationId = await createOrganization(token);
  const bad = await createProject(token, organizationId, silent.url);
  const good = {
    known: await createProject(token, organizationId, healthy.url),
    new: await createProject(token, organizationId, healthy.url),
  };
  for (let i = 1; i < SILENT_ENDPOINTS; i++) {
    await call('POST', `/v1/projects/${bad.projectId}/endpoints`, token, {
      url: silent.url,
      subscribedEvents: ['*'],
    });
  }

  await send(good.known.key);
  await sleep(1500);
  for (let i = 0; i < BACKLOG; i++) await send(bad.key);
  await sleep(1000);
  for (let i = 0; i < SECONDS * 10; i++) {
    await Promise.all([send(good.known.key), send(good.new.key)]);
    await sleep(100);
  }
  await sleep(1000);

  failed = false;
  const ms = (value: number) => `${Math.round(value)} ms`;
  for (const name of ['known', 'new'] as const) {
    const { projectId } = good[name];
    const [row] = await stack.prisma.$queryRaw<
      { sent: number; arrived: number; p50: number; p95: number; max: number }[]
    >`
    SELECT count(*)::int AS sent, count(finished_at)::int AS arrived,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY wait) AS p50,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY wait) AS p95,
      max(wait) AS max
    FROM (
      SELECT d.finished_at, extract(epoch FROM
        coalesce(a.started_at, now()) - d.created_at)::float8 * 1000 AS wait
      FROM event_deliveries AS d LEFT JOIN delivery_attempts AS a
        ON a.project_id = d.project_id AND a.delivery_id = d.id
        AND a.attempt_number = 1
      WHERE d.project_id = ${projectId}::uuid) AS waits`;
    if (!row) throw new Error('No deliveries');
    console.log(
      `  Healthy, ${name}: ${row.arrived} of ${row.sent} arrived, waited median ${ms(row.p50)}, 95% under ${ms(row.p95)}, longest ${ms(row.max)}`,
    );
    const limits = Object.entries(LIMITS[name]) as [
      'p50' | 'p95' | 'max',
      number,
    ][];
    if (
      row.arrived < row.sent ||
      limits.some(([measure, limit]) => row[measure] > limit)
    ) {
      failed = true;
    }
  }
  const tried = await stack.prisma.deliveryAttempt.count({
    where: { projectId: bad.projectId },
  });
  const rows = await stack.prisma.outboxEvent.count({
    where: { projectId: bad.projectId },
  });
  console.log(
    `  Silent: ${SILENT_ENDPOINTS} endpoints, ${SILENT_ENDPOINTS * BACKLOG} deliveries, ${tried} attempts, ${rows} times queued`,
  );
} catch (error) {
  console.error(error);
}
silent.stop();
healthy.stop();
await stack.stop();
process.exit(failed ? 1 : 0);

async function send(key: string): Promise<void> {
  const response = await fetch(`${API_URL}/v1/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ eventType: 'order.created', data: { id: 1 } }),
  });
  if (response.status !== 202) throw new Error(`Got ${response.status}`);
}
