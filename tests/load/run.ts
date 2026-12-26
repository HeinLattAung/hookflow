// Sends events at a fixed rate and checks that every one of them arrives.
//
//   pnpm test:load                          200 events a second for 20 seconds
//   pnpm test:load --rate 400 --seconds 60
//   pnpm test:load --crash                  also kills the worker in the middle
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { createOrganization, createProject, register } from '../account.ts';
import { startReceiver } from '../receiver.ts';
import { API_METRICS_URL, API_URL, startStack } from '../stack.ts';

const { values } = parseArgs({
  options: {
    rate: { type: 'string', default: '200' },
    seconds: { type: 'string', default: '20' },
    crash: { type: 'boolean', default: false },
  },
});
const rate = Number(values.rate);
const seconds = Number(values.seconds);
/** Twice what the rate limit of each project needs. */
const projects = Math.ceil(rate / 50);
/** A crashed delivery waits for its 60 second lease, then for its retry. */
const DRAIN_MS = values.crash ? 120_000 : 60_000;

const stack = await startStack();
const receiver = await startReceiver();
process.once('SIGINT', () => void finish(130));
receiver.answer = (response) =>
  void setTimeout(() => response.end('ok'), 20 + Math.random() * 60);

try {
  const { token } = await register();
  const organizationId = await createOrganization(token);
  const keys: string[] = [];
  for (let i = 0; i < projects; i++) {
    const project = await createProject(token, organizationId, receiver.url);
    keys.push(project.key);
  }

  const k6 = runK6(keys);
  if (values.crash) {
    await sleep((seconds * 1000) / 2);
    console.log('Killing the worker');
    await stack.crashWorker();
  }
  const [k6Code] = (await k6) as [number];
  await drain();
  const lost = await report();
  await finish(k6Code === 0 && lost === 0 ? 0 : 1);
} catch (error) {
  console.error(error);
  await finish(1);
}

function runK6(keys: string[]) {
  const linux = process.platform === 'linux';
  // Docker Desktop has no real host network, but a name for this computer.
  const url = linux
    ? API_URL
    : API_URL.replace('localhost', 'host.docker.internal');
  const env = { API_URL: url, KEYS: keys.join(), RATE: rate, SECONDS: seconds };
  const child = spawn(
    'docker',
    [
      'run',
      '--rm',
      '-i',
      ...(linux ? ['--network', 'host'] : []),
      // Without values, so the keys do not show up in the list of processes.
      ...Object.keys(env).flatMap((name) => ['-e', name]),
      'grafana/k6:2.4.0',
      'run',
      '--quiet',
      '-',
    ],
    {
      env: {
        ...process.env,
        ...Object.fromEntries(
          Object.entries(env).map(([name, value]) => [name, String(value)]),
        ),
      },
      stdio: ['pipe', 'inherit', 'inherit'],
    },
  );
  createReadStream(resolve(import.meta.dirname, 'events.js')).pipe(child.stdin);
  return once(child, 'exit');
}

async function drain(): Promise<void> {
  const deadline = Date.now() + DRAIN_MS;
  while (Date.now() < deadline) {
    const unfinished = await stack.prisma.eventDelivery.count({
      where: { status: { in: ['pending', 'processing'] } },
    });
    if (unfinished === 0) return;
    await sleep(250);
  }
}

/** Compares what the API accepted with what really reached the receiver. */
async function report(): Promise<number> {
  const metrics = await (await fetch(API_METRICS_URL)).text();
  const accepted = Number(
    /^hookflow_http_request_duration_seconds_count\{(?=.*events)(?=.*"202").* (\d+)$/m.exec(
      metrics,
    )?.[1] ?? 0,
  );
  const events = await stack.prisma.event.findMany({ select: { id: true } });
  const arrivals = new Map<string, number>();
  for (const { headers } of receiver.received) {
    const id = String(headers['x-hookflow-event-id']);
    arrivals.set(id, (arrivals.get(id) ?? 0) + 1);
  }
  // Accepted but never stored counts as lost too.
  const lost =
    events.filter(({ id }) => !arrivals.has(id)).length +
    Math.max(0, accepted - events.length);
  const [time] = await stack.prisma.$queryRaw<
    { p50: number; p95: number; max: number; perSecond: number }[]
  >`
    SELECT
      percentile_cont(0.5) WITHIN GROUP (ORDER BY wait) AS p50,
      percentile_cont(0.95) WITHIN GROUP (ORDER BY wait) AS p95,
      max(wait)::float8 AS max,
      (count(*) / extract(epoch FROM max(finished_at) - min(created_at)))::float8 AS "perSecond"
    FROM (
      SELECT d.created_at, d.finished_at,
        extract(epoch FROM a.started_at - d.created_at)::float8 AS wait
      FROM event_deliveries AS d JOIN delivery_attempts AS a
        ON a.project_id = d.project_id AND a.delivery_id = d.id
        AND a.attempt_number = 1
    ) AS first_attempts`;
  const ms = (value = 0) => `${Math.round(value * 1000)} ms`;
  console.log(`
  Events accepted         ${accepted}
  Lost                    ${lost}
  Delivered repeatedly    ${[...arrivals.values()].filter((n) => n > 1).length}
  Delivered per second    ${Math.round(time?.perSecond ?? 0)}
  Wait before sending     median ${ms(time?.p50)}, 95% under ${ms(time?.p95)}, longest ${ms(time?.max)}
`);
  return accepted === 0 ? 1 : lost;
}

async function finish(code: number): Promise<never> {
  receiver.stop();
  await stack.stop();
  process.exit(code);
}
