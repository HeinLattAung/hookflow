import type { WorkerEnv } from '@hookflow/config';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

/** Holds the worker's Redis connection. ioredis reconnects by itself after an outage. */
@Injectable()
export class RedisService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;

  constructor(@Inject(ConfigService) config: ConfigService<WorkerEnv, true>) {
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), {
      lazyConnect: true,
      // Wait for Redis to come back instead of failing commands during an outage.
      maxRetriesPerRequest: null,
    });
    this.client.on('ready', () => this.logger.log('Redis ready'));
    this.client.on('error', (error: Error & { code?: string }) =>
      this.logger.error(`Redis error: ${error.message || error.code}`),
    );
  }

  onModuleInit(): void {
    // Not awaited: the worker must start, and keep retrying, while Redis is down.
    // Failures are already reported by the 'error' listener.
    this.client.connect().catch(() => undefined);
  }

  onApplicationShutdown(): void {
    this.client.disconnect();
  }
}
