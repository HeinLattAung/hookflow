import type { WorkerEnv } from '@hookflow/config';
import { createAdapter, PrismaClient } from '@hookflow/database';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnApplicationShutdown
{
  constructor(config: ConfigService<WorkerEnv, true>) {
    super({
      adapter: createAdapter(config.get('DATABASE_URL', { infer: true })),
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
