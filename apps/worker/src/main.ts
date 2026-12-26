import type { WorkerEnv } from '@hookflow/config';
import { serveMetrics } from '@hookflow/metrics';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { MetricsService } from './metrics/metrics.service.js';

// The worker only consumes jobs. Its one HTTP route is /metrics.
const app = await NestFactory.createApplicationContext(AppModule);
app.enableShutdownHooks();

const config = app.get<ConfigService<WorkerEnv, true>>(ConfigService);
await serveMetrics(app.get(MetricsService).registry, {
  host: config.get('METRICS_HOST', { infer: true }),
  port: config.get('WORKER_METRICS_PORT', { infer: true }),
});
new Logger('Bootstrap').log('Worker started');
