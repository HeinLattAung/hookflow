import { Injectable } from '@nestjs/common';
import { BackgroundLoop } from '../common/background-loop.js';
import { PrismaService } from '../database/prisma.service.js';
import { DeliveryQueue, type OutboxRow } from './delivery-queue.js';

const BATCH_SIZE = 100;
const IDLE_MS = 500;

/** Moves due outbox rows from PostgreSQL to the queue. Any number can run at once. */
@Injectable()
export class OutboxPublisher extends BackgroundLoop {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: DeliveryQueue,
  ) {
    super();
  }

  protected async runOnce(): Promise<number> {
    // While Redis is down, rows simply wait in PostgreSQL.
    if (!this.queue.isReady) return IDLE_MS;
    // After a full batch, more rows are probably waiting.
    return (await this.publishBatch()) === BATCH_SIZE ? 0 : IDLE_MS;
  }

  /**
   * Publishes one batch and returns its size. Rows are marked only after the
   * queue accepted them. A crash in between publishes them again, never loses
   * them. SKIP LOCKED lets other publishers take the rows after these.
   */
  publishBatch(): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<OutboxRow[]>`
          SELECT id, project_id AS "projectId", delivery_id AS "deliveryId"
          FROM outbox_events
          WHERE published_at IS NULL AND available_at <= now()
          ORDER BY available_at, id
          LIMIT ${BATCH_SIZE}
          FOR UPDATE SKIP LOCKED`;
        if (rows.length === 0) return 0;

        await this.queue.publish(rows);
        await tx.outboxEvent.updateMany({
          where: { id: { in: rows.map(({ id }) => id) } },
          data: { publishedAt: new Date() },
        });
        return rows.length;
      },
      { timeout: 15_000 }, // longer than the queue's own timeout
    );
  }
}
