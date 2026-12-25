import { createTestDatabase } from '@hookflow/database/testing';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    redisUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const { url, drop } = await createTestDatabase();
  project.provide('databaseUrl', url);
  // createTestDatabase loaded .env, so REDIS_URL is known by now.
  project.provide('redisUrl', process.env.REDIS_URL ?? '');
  return drop;
}
