import type { ApiEnv } from '@hookflow/config';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { MetricsService } from './metrics/metrics.service.js';

/** The events route needs the exact bytes that were sent. */
export const APP_OPTIONS = { rawBody: true };

/** Everything main.ts and the e2e tests must configure identically. */
export function setupApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<ApiEnv, true>>(ConfigService);

  app.use(app.get(MetricsService).measure);
  // Decides which address request.ip is, for rate limits and the audit log.
  app.set('trust proxy', config.get('TRUST_PROXY_HOPS', { infer: true }));
  app.use(helmet());
  // Also the limit for event data. A larger body gets a 413.
  app.useBodyParser('json', { limit: '256kb' });
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGIN', { infer: true }),
    credentials: true, // the refresh token cookie
    // Otherwise the browser asks for permission again before almost every
    // request. Two hours is the most that Chrome accepts.
    maxAge: 7200,
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();

  const document = new DocumentBuilder()
    .setTitle('HookFlow API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .addCookieAuth('hookflow_refresh')
    .build();
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, document),
  );
}
