import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.js';

export * from './generated/client.js';

/** The driver adapter every PrismaClient in HookFlow is built with. */
export function createAdapter(connectionString: string): PrismaPg {
  return new PrismaPg({
    connectionString,
    // Fail instead of waiting forever when PostgreSQL is unreachable.
    connectionTimeoutMillis: 5000,
  });
}

export const createPrismaClient = (connectionString: string): PrismaClient =>
  new PrismaClient({ adapter: createAdapter(connectionString) });
