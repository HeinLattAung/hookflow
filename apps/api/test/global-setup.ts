import { createTestDatabase } from '@hookflow/database/testing';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const { url, drop } = await createTestDatabase();
  project.provide('databaseUrl', url);
  return drop;
}
