import type { WorkerEnv } from '@hookflow/config';
import { DELIVERY_QUEUE, type DeliveryJob } from '@hookflow/shared';
import {
  type BeforeApplicationShutdown,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker } from 'bullmq';
import { DeliveryService } from './delivery.service.js';

/** Attempts in progress at once, per worker process. They mostly wait. */
const CONCURRENCY = 20;

/** The receiving side of the BullMQ queue. */
@Injectable()
export class DeliveryWorker
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(DeliveryWorker.name);
  private worker?: Worker<DeliveryJob>;

  constructor(
    private readonly deliveries: DeliveryService,
    private readonly config: ConfigService<WorkerEnv, true>,
  ) {}

  onApplicationBootstrap(): void {
    this.worker = new Worker<DeliveryJob>(
      DELIVERY_QUEUE,
      ({ data }) => this.deliveries.deliver(data),
      {
        connection: {
          url: this.config.get('REDIS_URL', { infer: true }),
          maxRetriesPerRequest: null, // wait for Redis instead of failing
          retryStrategy: (attempt) => Math.min(attempt * 200, 2000),
        },
        concurrency: CONCURRENCY,
      },
    );
    this.worker.on('failed', (job, error) => {
      this.logger.error(`Delivery ${job?.data.deliveryId}: ${error.message}`);
    });
    this.worker.on('error', () => undefined); // DeliveryQueue logs outages
  }

  /** Takes no new jobs, and lets the current attempts finish. */
  async beforeApplicationShutdown(): Promise<void> {
    await this.worker?.close();
  }
}
