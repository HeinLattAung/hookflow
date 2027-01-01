import type { WorkerEnv } from '@hookflow/config';
import { DELIVERY_QUEUE, type DeliveryJob } from '@hookflow/shared';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

export interface OutboxRow {
  id: bigint;
  projectId: string;
  deliveryId: string;
  endpointId: string;
}

/** The sending side of the BullMQ queue. */
@Injectable()
export class DeliveryQueue implements OnApplicationShutdown {
  private readonly logger = new Logger(DeliveryQueue.name);
  private readonly redis: Redis;
  private readonly queue: Queue<DeliveryJob>;
  private reachable = true;

  constructor(config: ConfigService<WorkerEnv, true>) {
    this.redis = new Redis(config.get('REDIS_URL', { infer: true }), {
      // Fail fast during an outage. The outbox keeps the rows and tries again.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      commandTimeout: 5000,
      // Keep reconnecting for as long as the outage lasts.
      retryStrategy: (attempt) => Math.min(attempt * 200, 2000),
    });
    this.redis.on('ready', () => {
      this.reachable = true;
      this.logger.log('Redis ready');
    });
    this.redis.on('error', (error: Error & { code?: string }) => {
      // Once per outage, not once per reconnection attempt.
      if (!this.reachable) return;
      this.reachable = false;
      this.logger.error(`Redis unreachable: ${error.message || error.code}`);
    });
    this.queue = new Queue(DELIVERY_QUEUE, {
      connection: this.redis,
      defaultJobOptions: {
        // PostgreSQL is the history, so Redis keeps no finished jobs.
        removeOnComplete: true,
        removeOnFail: true,
        // For our own failures, such as PostgreSQL being down: about 17 minutes.
        // A webhook that fails is not a failed job.
        attempts: 11,
        backoff: { type: 'exponential', delay: 1000 },
      },
    });
    this.queue.on('error', () => undefined); // already logged above
  }

  get isReady(): boolean {
    return this.redis.status === 'ready';
  }

  /** How many jobs wait for a worker, or are with one. */
  async counts(): Promise<Record<string, number>> {
    // BullMQ would wait for as long as the outage lasts.
    if (!this.isReady) throw new Error('Redis is not ready');
    return this.queue.getJobCounts('waiting', 'active', 'delayed');
  }

  /** BullMQ ignores a job id it already holds, so publishing twice is harmless. */
  async publish(rows: OutboxRow[]): Promise<void> {
    await this.queue.addBulk(
      rows.map(({ id, projectId, deliveryId, endpointId }) => ({
        name: 'deliver',
        data: { projectId, deliveryId, endpointId },
        opts: { jobId: `outbox-${id}` },
      })),
    );
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
