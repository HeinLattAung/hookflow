import { setTimeout as sleep } from 'node:timers/promises';
import {
  type BeforeApplicationShutdown,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { DeliveryQueue, type OutboxRow } from './delivery-queue.js';

const BATCH_SIZE = 100;
const IDLE_MS = 500;
const ERROR_MS = 2000;

/** Moves due outbox rows from PostgreSQL to the queue. Any number can run at once. */
@Injectable()
export class OutboxPublisher
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(OutboxPublisher.name);
  private readonly stop = new AbortController();
  private loop = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: DeliveryQueue,
  ) {}

  onApplicationBootstrap(): void {
    this.loop = this.run();
  }

  /** Finishes the current batch before the connections close. */
  async beforeApplicationShutdown(): Promise<void> {
    this.stop.abort();
    await this.loop;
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

  private async run(): Promise<void> {
    const { signal } = this.stop;
    while (!signal.aborted) {
      let delay = IDLE_MS;
      try {
        // While Redis is down, rows simply wait in PostgreSQL.
        if (this.queue.isReady && (await this.publishBatch()) === BATCH_SIZE) {
          delay = 0; // more rows are probably waiting
        }
      } catch (error) {
        this.logger.error('Could not publish the outbox, will retry', error);
        delay = ERROR_MS;
      }
      await sleep(delay, undefined, { signal }).catch(() => undefined);
    }
  }
}
