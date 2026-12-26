import type { ApiEnv } from '@hookflow/config';
import { serveMetrics } from '@hookflow/metrics';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { MetricsService } from './metrics/metrics.service.js';
import { APP_OPTIONS, setupApp } from './setup-app.js';

const app = await NestFactory.create<NestExpressApplication>(
  AppModule,
  APP_OPTIONS,
);
setupApp(app);

const config = app.get<ConfigService<ApiEnv, true>>(ConfigService);
await serveMetrics(app.get(MetricsService).registry, {
  host: config.get('METRICS_HOST', { infer: true }),
  port: config.get('API_METRICS_PORT', { infer: true }),
});
await app.listen(
  config.get('API_PORT', { infer: true }),
  config.get('API_HOST', { infer: true }),
);
new Logger('Bootstrap').log(`API listening on ${await app.getUrl()}`);
