import type { ApiEnv } from '@hookflow/config';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './setup-app.js';

const app = await NestFactory.create(AppModule);
setupApp(app);

const config = app.get<ConfigService<ApiEnv, true>>(ConfigService);
await app.listen(
  config.get('API_PORT', { infer: true }),
  config.get('API_HOST', { infer: true }),
);
new Logger('Bootstrap').log(`API listening on ${await app.getUrl()}`);
