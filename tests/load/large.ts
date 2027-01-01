// Times what the dashboard asks for, in a project with a million events.
//
//   pnpm test:large
//   pnpm test:large --events 100000
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { startReceiver } from '../receiver.ts';
import { API_URL, startStack } from '../stack.ts';

const { values } = parseArgs({
  options: {
    events: { type: 'string', default: '1000000' },
  },
});
const EVENTS = Number(values.events);
const DAYS = 30;
const TRIES = 15;
/** Allowed for the slowest of all tries but one. */
const MAX_MS = 100;
const MAX_ANALYTICS_MS = 400;

const stack = await startStack();
const { prisma } = stack;
const receiver = await startReceiver();
let failed = true;
try {
  failed = !(await run());
} catch (error) {
  console.error(error);
}
receiver.stop();
await stack.stop();
process.exit(failed ? 1 : 0);

async function run(): Promise<boolean> {
  const { token } = await register();
  const organizationId = await createOrganization(token);
  const { projectId, key } = await createProject(
    token,
    organizationId,
    receiver.url,
  );
  const project = `/v1/projects/${projectId}`;
  await call('POST', `${project}/endpoints`, token, {
    url: `${receiver.url}/second`,
    subscribedEvents: ['order.paid'],
  });
  const endpoints = await call<{ id: string }[]>(
    'GET',
    `${project}/endpoints`,
    token,
  );
  const started = Date.now();
  await fill(
    projectId,
    endpoints.map(({ id }) => id),
  );
  const [size] = await prisma.$queryRaw<{ size: string }[]>`
    SELECT pg_size_pretty(pg_database_size(current_database())) AS size`;
  console.log(
    `${EVENTS} events in ${Math.round((Date.now() - started) / 1000)} s, ${size?.size}`,
  );

  const middle = new Date(Date.now() - (DAYS / 2) * 86_400_000);
  const cursor = `${middle
    .getTime()
    .toString(16)
    .padStart(12, '0')
    .replace(/^(.{8})/, '$1-')}-7000-8000-000000000000`;
  const [one] = endpoints;
  const paths = {
    analytics: ['1h', '24h', '7d', '30d'].map(
      (range) => `analytics?range=${range}`,
    ),
    lists: [
      'events',
      'events?eventType=order.paid',
      'events?eventType=never.sent',
      `events?cursor=${cursor}`,
      'deliveries',
      'deliveries?status=dead',
      'deliveries?status=dead&latest=true',
      'deliveries?status=pending',
      'deliveries?status=canceled',
      `deliveries?endpointId=${one!.id}`,
      `deliveries?endpointId=${one!.id}&status=dead`,
      `deliveries?endpointId=${one!.id}&status=canceled`,
      `deliveries?cursor=${cursor}`,
      'endpoints',
      'replays',
    ],
  };
  let ok = true;
  for (const path of [...paths.analytics, ...paths.lists]) {
    const times: number[] = [];
    for (let i = 0; i < TRIES; i++) {
      const start = performance.now();
      await call('GET', `${project}/${path}`, token);
      times.push(performance.now() - start);
      await sleep(100); // the limit is ten a second for each user
    }
    times.sort((a, b) => a - b);
    const limit = path.startsWith('analytics') ? MAX_ANALYTICS_MS : MAX_MS;
    const high = times.at(-2)!;
    if (high > limit) ok = false;
    console.log(
      `${high > limit ? '✗' : '✓'} ${times[7]!.toFixed(0).padStart(5)} ms, high ${high.toFixed(0).padStart(5)} ms  ${path.replace(one!.id, '…').replace(cursor, '…')}`,
    );
  }

  const times: number[] = [];
  for (let i = 0; i < 200; i++) {
    const start = performance.now();
    const response = await fetch(`${API_URL}/v1/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        'Idempotency-Key': `large-${i}`,
      },
      body: JSON.stringify({ eventType: 'order.paid', data: { id: i } }),
    });
    if (response.status !== 202) throw new Error(`Got ${response.status}`);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  console.log(
    `  Accepting an event: median ${times[100]!.toFixed(1)} ms, 95% under ${times[190]!.toFixed(1)} ms`,
  );
  if (times[190]! > MAX_MS) ok = false;
  const wait = Date.now();
  while (receiver.received.length < 400 && Date.now() - wait < 20_000) {
    await sleep(100);
  }
  console.log(`  Delivered ${receiver.received.length} of 400`);
  return ok && receiver.received.length === 400;
}

/** Spread evenly over the days: 1.2 deliveries for each event. */
async function fill(projectId: string, [all, paid]: string[]) {
  // A UUIDv7 made at that moment.
  const id = `(lpad(to_hex((extract(epoch FROM t) * 1000)::bigint), 12, '0')
    || '7' || substr(md5(random()::text), 1, 3)
    || '8' || substr(md5(random()::text), 1, 15))::uuid`;
  const perDay = Math.ceil(EVENTS / DAYS);
  for (let day = DAYS; day > 0; day--) {
    await prisma.$transaction(
      async (tx) => {
        // The rows fit together, so checking each foreign key only takes time.
        await tx.$executeRawUnsafe(
          "SET LOCAL session_replication_role = 'replica'",
        );
        await tx.$executeRawUnsafe(`
          CREATE TEMP TABLE sample ON COMMIT DROP AS
          SELECT t, ${id} AS event_id, ${id} AS first_id, ${id} AS second_id,
            (ARRAY['order.created', 'order.shipped', 'order.updated', 'user.created', 'order.paid'])[1 + n % 5] AS type,
            random() AS luck
          FROM (
            SELECT n, date_trunc('milliseconds', now() - interval '10 minutes'
              - make_interval(secs => ((${day} - 1) + (${perDay} - n)::float8 / ${perDay}) * 86400)) AS t
            FROM generate_series(1, ${perDay}) AS n
          ) AS times`);
        await tx.$executeRawUnsafe(`
          INSERT INTO events (project_id, id, event_type, payload, created_at)
          SELECT '${projectId}'::uuid, event_id, type,
            json_build_object('orderId', 'ord_' || left(event_id::text, 8), 'total', 49.9), t
          FROM sample`);
        await tx.$executeRawUnsafe(`
          INSERT INTO event_deliveries (project_id, id, event_id, endpoint_id,
            status, attempt_count, next_attempt_at, created_at, finished_at)
          SELECT '${projectId}'::uuid, first_id, event_id, '${all}'::uuid,
            (CASE WHEN luck < 0.002 THEN 'dead' ELSE 'succeeded' END)::delivery_status,
            CASE WHEN luck < 0.03 THEN 2 ELSE 1 END, NULL::timestamptz, t, t + interval '7 seconds'
          FROM sample
          UNION ALL
          SELECT '${projectId}'::uuid, second_id, event_id, '${paid}'::uuid,
            'succeeded'::delivery_status, 1, NULL::timestamptz, t, t + interval '1 second'
          FROM sample WHERE type = 'order.paid'`);
        await tx.$executeRawUnsafe(`
          INSERT INTO delivery_attempts (project_id, delivery_id, attempt_number,
            started_at, duration_ms, response_status, response_body)
          SELECT '${projectId}'::uuid, first_id, 1, t, 40 + (random() * 90)::int,
            CASE WHEN luck < 0.03 THEN 503 ELSE 200 END, 'ok' FROM sample
          UNION ALL
          SELECT '${projectId}'::uuid, first_id, 2, t + interval '6 seconds', 60,
            CASE WHEN luck < 0.002 THEN 404 ELSE 200 END, 'ok' FROM sample WHERE luck < 0.03
          UNION ALL
          SELECT '${projectId}'::uuid, second_id, 1, t, 40 + (random() * 90)::int, 200, 'ok'
          FROM sample WHERE type = 'order.paid'`);
      },
      { timeout: 120_000 },
    );
  }
  await prisma.$executeRawUnsafe('VACUUM ANALYZE');
}
