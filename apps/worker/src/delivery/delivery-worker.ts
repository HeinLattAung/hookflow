import type { WorkerEnv } from '@hookflow/config';
import { DELIVERY_QUEUE, type DeliveryJob } from '@hookflow/shared';
import {
  type BeforeApplicationShutdown,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DelayedError, type Job, Worker } from 'bullmq';
import { MetricsService } from '../metrics/metrics.service.js';
import { DeliveryService } from './delivery.service.js';
import { PLACES, Places } from './places.js';

/** The receiving side of the BullMQ queue. */
@Injectable()
export class DeliveryWorker
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(DeliveryWorker.name);
  private readonly places = new Places();
  private worker?: Worker<DeliveryJob>;

  constructor(
    private readonly deliveries: DeliveryService,
    private readonly metrics: MetricsService,
    private readonly config: ConfigService<WorkerEnv, true>,
  ) {}

  onApplicationBootstrap(): void {
    this.worker = new Worker<DeliveryJob>(
      DELIVERY_QUEUE,
      (job, token) => this.process(job, token),
      {
        connection: {
          url: this.config.get('REDIS_URL', { infer: true }),
          maxRetriesPerRequest: null, // wait for Redis instead of failing
          retryStrategy: (attempt) => Math.min(attempt * 200, 2000),
        },
        concurrency: PLACES,
      },
    );
    this.worker.on('failed', (job, error) => {
      this.logger.error(`Delivery ${job?.data.deliveryId}: ${error.message}`);
    });
    this.worker.on('error', () => undefined); // DeliveryQueue logs outages
  }

  private async process(job: Job<DeliveryJob>, token?: string): Promise<void> {
    const { data } = job;
    const entry = this.places.enter(data.endpointId ?? data.deliveryId);
    if ('waitMs' in entry) {
      this.metrics.postponed.inc();
      if (entry.slow) return this.deliveries.postpone(data, entry.waitMs);
      // A short wait stays in Redis. PostgreSQL is only read twice a second, which
      // would hold up a busy endpoint. If Redis loses it, the recovery sweep helps.
      await job.moveToDelayed(Date.now() + entry.waitMs, token);
      throw new DelayedError();
    }
    let answerMs: number | undefined;
    try {
      answerMs = await this.deliveries.deliver(data);
    } finally {
      entry.leave(answerMs);
    }
  }

  /** Takes no new jobs, and lets the current attempts finish. */
  async beforeApplicationShutdown(): Promise<void> {
    await this.worker?.close();
  }
}
