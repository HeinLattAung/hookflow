import { Prisma } from '@hookflow/database';
import { Injectable } from '@nestjs/common';
import { BackgroundLoop } from '../common/background-loop.js';
import { PrismaService } from '../database/prisma.service.js';

const BATCH_SIZE = 1000;
const INTERVAL_MS = 60 * 60_000;
/** Lets other workers and requests through between two batches. */
const PAUSE_MS = 100;

/**
 * What nothing reads any more. An hour is added, so that a request which just saw
 * a row does not lose it. Events and their history are never deleted here.
 */
const LEFTOVERS = {
  'refresh tokens': Prisma.sql`
    DELETE FROM refresh_tokens WHERE id IN (
      SELECT id FROM refresh_tokens
      WHERE expires_at < now() - interval '1 hour'
      LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED)`,
  'idempotency keys': Prisma.sql`
    DELETE FROM idempotency_keys WHERE (project_id, key) IN (
      SELECT project_id, key FROM idempotency_keys
      WHERE expires_at < now() - interval '1 hour'
      ORDER BY expires_at
      LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED)`,
  'signing secrets': Prisma.sql`
    DELETE FROM endpoint_secrets WHERE (project_id, id) IN (
      SELECT project_id, id FROM endpoint_secrets
      WHERE expires_at < now() - interval '1 hour'
      LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED)`,
  // The recovery sweep still looks at rows of the last minutes.
  'outbox rows': Prisma.sql`
    DELETE FROM outbox_events WHERE id IN (
      SELECT id FROM outbox_events
      WHERE published_at < now() - interval '1 day'
      ORDER BY id
      LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED)`,
};

/** Deletes expired tokens, keys and secrets, and finished queue rows. */
@Injectable()
export class CleanupService extends BackgroundLoop {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  protected async runOnce(): Promise<number> {
    const deleted = await this.deleteBatches();
    const counts = Object.entries(deleted).filter(([, count]) => count > 0);
    if (counts.length === 0) return INTERVAL_MS;
    this.logger.log(
      `Deleted ${counts.map(([name, count]) => `${count} ${name}`).join(', ')}`,
    );
    return counts.some(([, count]) => count === BATCH_SIZE)
      ? PAUSE_MS
      : INTERVAL_MS;
  }

  /** At most one batch of each kind. Returns how many rows it deleted. */
  async deleteBatches(): Promise<Record<keyof typeof LEFTOVERS, number>> {
    const deleted: Record<string, number> = {};
    for (const [name, statement] of Object.entries(LEFTOVERS)) {
      deleted[name] = await this.prisma.$executeRaw(statement);
    }
    return deleted as Record<keyof typeof LEFTOVERS, number>;
  }
}
