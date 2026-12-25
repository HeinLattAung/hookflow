import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { TestProject } from 'vitest/node';
import { createPrismaClient } from '../src/index.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Creates a temporary database from the real migrations, and drops it afterwards. */
export default async function setup(project: TestProject) {
  const envFile = resolve(import.meta.dirname, '../../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

  const name = `hookflow_test_${process.pid}`;
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${name}`;

  const admin = createPrismaClient(process.env.DATABASE_URL);
  const drop = async () => {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${name} (FORCE)`);
    await admin.$disconnect();
  };

  await admin.$executeRawUnsafe(`CREATE DATABASE ${name}`);
  try {
    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url.href },
      stdio: 'pipe',
    });
  } catch (error) {
    await drop();
    throw error;
  }

  project.provide('databaseUrl', url.href);
  return drop;
}
