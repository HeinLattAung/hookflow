import type { ApiEnv } from '@hookflow/config';
import { createAdapter, PrismaClient } from '@hookflow/database';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Connects on the first query, so the API can start while PostgreSQL is down. */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnApplicationShutdown
{
  constructor(@Inject(ConfigService) config: ConfigService<ApiEnv, true>) {
    super({
      adapter: createAdapter(config.get('DATABASE_URL', { infer: true })),
    });
  }

  // After the HTTP server has closed, so requests in progress can finish.
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
