import type { TestProject } from 'vitest/node';
import { createTestDatabase } from '../src/testing.js';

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
