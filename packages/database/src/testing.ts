import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPrismaClient, type PrismaClient } from './index.js';

const PREFIX = 'hookflow_test_';
const packageRoot = resolve(import.meta.dirname, '..');

/** For tests only: a temporary database built from the real migrations. */
export async function createTestDatabase(): Promise<{
  url: string;
  drop: () => Promise<void>;
}> {
  const envFile = resolve(packageRoot, '../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

  const name = `${PREFIX}${process.pid}`;
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${name}`;

  const admin = createPrismaClient(process.env.DATABASE_URL);
  const drop = async () => {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${name} (FORCE)`);
    await admin.$disconnect();
  };

  await dropAbandoned(admin);
  await admin.$executeRawUnsafe(`CREATE DATABASE ${name}`);
  try {
    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      cwd: packageRoot,
      env: { ...process.env, DATABASE_URL: url.href },
      stdio: 'pipe',
    });
  } catch (error) {
    await drop();
    throw error;
  }
  return { url: url.href, drop };
}

/** Interrupted runs never drop their database. The name holds the process id. */
async function dropAbandoned(admin: PrismaClient): Promise<void> {
  const databases = await admin.$queryRaw<{ name: string }[]>`
    SELECT datname::text AS name FROM pg_database
    WHERE starts_with(datname::text, ${PREFIX})`;
  for (const { name } of databases) {
    const pid = Number(name.slice(PREFIX.length));
    // Other suites run at the same time, so leave databases of live processes.
    if (!Number.isInteger(pid) || (pid !== process.pid && isRunning(pid))) {
      continue;
    }
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${name} (FORCE)`);
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0); // signal 0 only checks that the process exists
    return true;
  } catch (error) {
    // EPERM: it exists, but belongs to another user.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
