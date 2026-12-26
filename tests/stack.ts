import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, openSync, readFileSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createPrismaClient, type PrismaClient } from '@hookflow/database';
import { createTestDatabase } from '@hookflow/database/testing';

const root = resolve(import.meta.dirname, '..');
const logs = resolve(import.meta.dirname, 'test-results/logs');

// Not the ports of pnpm dev, so both can run at the same time.
const PORTS = { api: 4110, dashboard: 3110, apiMetrics: 9474, worker: 9475 };
/** Also in the test:browser script, because Next.js builds it into the pages. */
export const API_URL = `http://localhost:${PORTS.api}`;
/** Prometheus format, from the API process. */
export const API_METRICS_URL = `http://127.0.0.1:${PORTS.apiMetrics}/metrics`;
export const DASHBOARD_URL = `http://localhost:${PORTS.dashboard}`;

export interface Stack {
  prisma: PrismaClient;
  /** Kills the worker while it is sending, then starts another one. */
  crashWorker: () => Promise<void>;
  stop: () => Promise<void>;
}

/**
 * Runs the built apps as real processes, with a temporary database and a Redis
 * database of their own. Needs pnpm build and pnpm infra:up.
 */
export async function startStack({ dashboard = false } = {}): Promise<Stack> {
  mkdirSync(logs, { recursive: true });
  const database = await createTestDatabase(); // also loads .env
  const prisma = createPrismaClient(database.url);
  const children = new Set<ChildProcess>();

  // 14 and 15 are taken by other tests.
  const redis = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
  redis.pathname = '/13';
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: database.url,
    REDIS_URL: redis.href,
    API_HOST: '127.0.0.1',
    API_PORT: String(PORTS.api),
    API_METRICS_PORT: String(PORTS.apiMetrics),
    WORKER_METRICS_PORT: String(PORTS.worker),
    CORS_ORIGIN: DASHBOARD_URL,
    ALLOW_PRIVATE_ENDPOINTS: 'true', // the receivers run on this computer
  };

  const run = (name: string, args: string[], cwd: string, extra = {}) => {
    const log = openSync(resolve(logs, `${name}.log`), 'w');
    const child = spawn(process.execPath, args, {
      cwd,
      env: { ...env, ...extra },
      stdio: ['ignore', log, log],
    });
    children.add(child);
    child.once('exit', () => children.delete(child));
    return child;
  };
  const runApp = (name: string) =>
    run(name, ['dist/main.js'], resolve(root, 'apps', name));

  const stop = async () => {
    // Together, and with a limit: a hanging process must not block the cleanup.
    await Promise.all(
      [...children].map(async (child) => {
        const exit = once(child, 'exit');
        child.kill('SIGTERM');
        const timer = setTimeout(() => child.kill('SIGKILL'), 15_000);
        await exit;
        clearTimeout(timer);
      }),
    );
    await prisma.$disconnect();
    await database.drop();
    await flushRedis(redis);
  };

  try {
    await flushRedis(redis);
    let worker = runApp('worker');
    runApp('api');
    await waitFor(`${API_URL}/health/ready`, 'api');
    if (dashboard) {
      // Next.js writes finished pages here while it runs. They stay when Turborepo
      // restores another build, and would load the scripts of the old one.
      rmSync(resolve(root, 'apps/dashboard/.next/server/route-cache'), {
        recursive: true,
        force: true,
      });
      const next = resolve(
        root,
        'apps/dashboard/node_modules/next/dist/bin/next',
      );
      const args = [next, 'start', '--hostname', '127.0.0.1'];
      run(
        'dashboard',
        [...args, '--port', String(PORTS.dashboard)],
        resolve(root, 'apps/dashboard'),
        { NODE_ENV: 'production' },
      );
      await waitFor(`${DASHBOARD_URL}/login`, 'dashboard');
    }
    return {
      prisma,
      stop,
      async crashWorker() {
        const exit = once(worker, 'exit');
        const sending = { where: { status: 'processing' } } as const;
        while (!(await prisma.eventDelivery.count(sending))) await sleep(5);
        worker.kill('SIGKILL');
        await exit;
        worker = runApp('worker');
      },
    };
  } catch (error) {
    await stop();
    throw error;
  }

  async function waitFor(url: string, name: string) {
    for (let i = 0; i < 150; i++) {
      const ok = await fetch(url).then(
        (response) => response.ok,
        () => false,
      );
      if (ok) return;
      await sleep(200);
    }
    const log = readFileSync(resolve(logs, `${name}.log`), 'utf8');
    throw new Error(`${name} did not start:\n${log.slice(-2000)}`);
  }
}

/** Only the one Redis database that these tests use. */
async function flushRedis(url: URL): Promise<void> {
  const socket = connect(Number(url.port || 6379), url.hostname);
  // Redis closes the connection after QUIT, which ends the loop.
  socket.write(`SELECT ${url.pathname.slice(1)}\r\nFLUSHDB\r\nQUIT\r\n`);
  let reply = '';
  for await (const chunk of socket) reply += String(chunk);
  if (reply !== '+OK\r\n'.repeat(3)) throw new Error(`Redis said: ${reply}`);
}
