import { setTimeout as sleep } from 'node:timers/promises';
import { Gauge } from '@hookflow/metrics';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { DeliveryQueue } from '../outbox/delivery-queue.js';
import { MetricsService } from './metrics.service.js';

/**
 * The state of PostgreSQL and Redis, read whenever Prometheus asks. All workers
 * report the same numbers, so queries take the max of them, not the sum.
 *
 * An outage must not break the page: that is when the other metrics matter most.
 * The values of the broken system are left out instead of repeating old ones.
 */
@Injectable()
export class SystemMetrics {
  constructor(
    { registry }: MetricsService,
    prisma: PrismaService,
    queue: DeliveryQueue,
  ) {
    const registers = [registry];

    // Prometheus reads the gauges at the same time, so they share one query.
    const outbox = shared(async () => {
      const [row] = await prisma.$queryRaw<{ count: number; age: number }[]>`
        SELECT count(*)::int AS count,
          coalesce(extract(epoch FROM now() - min(available_at)), 0)::float8 AS age
        FROM outbox_events
        WHERE published_at IS NULL AND available_at <= now()`;
      return row;
    });
    new Gauge({
      name: 'hookflow_postgres_up',
      help: '1 if the worker can query PostgreSQL',
      registers,
      async collect() {
        this.set((await outbox()) ? 1 : 0);
      },
    });
    new Gauge({
      name: 'hookflow_outbox_due_rows',
      help: 'Outbox rows that are due and not yet in the queue',
      registers,
      async collect() {
        const row = await outbox();
        if (row) this.set(row.count);
        else this.remove();
      },
    });
    new Gauge({
      name: 'hookflow_outbox_oldest_due_seconds',
      help: 'How long the oldest due outbox row has been waiting',
      registers,
      async collect() {
        const row = await outbox();
        if (row) this.set(row.age);
        else this.remove();
      },
    });

    const jobCounts = shared(() => queue.counts());
    new Gauge({
      name: 'hookflow_redis_up',
      help: '1 if the worker can reach Redis',
      registers,
      async collect() {
        this.set((await jobCounts()) ? 1 : 0);
      },
    });
    new Gauge({
      name: 'hookflow_queue_jobs',
      help: 'Jobs in the delivery queue',
      labelNames: ['state'],
      registers,
      async collect() {
        const counts = await jobCounts();
        this.reset();
        for (const [state, count] of Object.entries(counts ?? {})) {
          this.set({ state }, count);
        }
      },
    });
  }
}

/** Shorter than the scrape timeout of Prometheus. */
const TIMEOUT_MS = 3000;

/** Callers that overlap get the same answer. A failure becomes undefined. */
function shared<T>(read: () => Promise<T>): () => Promise<T | undefined> {
  let current: Promise<T | undefined> | undefined;
  return () =>
    (current ??= Promise.race([
      read().catch(() => undefined),
      sleep(TIMEOUT_MS, undefined, { ref: false }),
    ]).finally(() => (current = undefined)));
}
