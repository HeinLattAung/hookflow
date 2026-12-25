import type { ApiEnv } from '@hookflow/config';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

/** Everything main.ts and the e2e tests must configure identically. */
export function setupApp(app: INestApplication): void {
  const config = app.get<ConfigService<ApiEnv, true>>(ConfigService);

  app.use(helmet());
  app.enableCors({ origin: config.get('CORS_ORIGIN', { infer: true }) });
  app.enableShutdownHooks();

  const document = new DocumentBuilder()
    .setTitle('HookFlow API')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, document),
  );
}
