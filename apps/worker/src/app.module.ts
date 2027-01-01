import { resolve } from 'node:path';
import { parseWorkerEnv } from '@hookflow/config';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaService } from './database/prisma.service.js';
import { DeliveryService } from './delivery/delivery.service.js';
import { DeliveryWorker } from './delivery/delivery-worker.js';
import { MetricsService } from './metrics/metrics.service.js';
import { SystemMetrics } from './metrics/system-metrics.js';
import { DeliveryQueue } from './outbox/delivery-queue.js';
import { OutboxPublisher } from './outbox/outbox-publisher.js';
import { CleanupService } from './recovery/cleanup.service.js';
import { KeyRotationService } from './recovery/key-rotation.service.js';
import { RecoveryService } from './recovery/recovery.service.js';
import { ReplayService } from './replay/replay.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(import.meta.dirname, '../../../.env'),
      validate: parseWorkerEnv,
    }),
  ],
  providers: [
    PrismaService,
    MetricsService,
    SystemMetrics,
    DeliveryQueue,
    OutboxPublisher,
    DeliveryService,
    DeliveryWorker,
    RecoveryService,
    ReplayService,
    KeyRotationService,
    CleanupService,
  ],
})
export class AppModule {}
