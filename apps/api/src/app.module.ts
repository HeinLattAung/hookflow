import { resolve } from 'node:path';
import { parseApiEnv } from '@hookflow/config';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AnalyticsController } from './analytics/analytics.controller.js';
import { AnalyticsService } from './analytics/analytics.service.js';
import { ApiKeysController } from './api-keys/api-keys.controller.js';
import { ApiKeysService } from './api-keys/api-keys.service.js';
import { AuditController } from './audit/audit.controller.js';
import { AuditService } from './audit/audit.service.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { DeliveriesController } from './deliveries/deliveries.controller.js';
import { DeliveriesService } from './deliveries/deliveries.service.js';
import { EndpointsController } from './endpoints/endpoints.controller.js';
import { EndpointsService } from './endpoints/endpoints.service.js';
import { EventsController } from './events/events.controller.js';
import { EventsService } from './events/events.service.js';
import { HealthController } from './health/health.controller.js';
import { MetricsService } from './metrics/metrics.service.js';
import { MembersService } from './organizations/members.service.js';
import { OrganizationsController } from './organizations/organizations.controller.js';
import { OrganizationsService } from './organizations/organizations.service.js';
import { ProjectsController } from './projects/projects.controller.js';
import { ProjectsService } from './projects/projects.service.js';
import { ReplaysController } from './replays/replays.controller.js';
import { ReplaysService } from './replays/replays.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(import.meta.dirname, '../../../.env'),
      validate: parseApiEnv,
    }),
    DatabaseModule,
    AuthModule,
  ],
  controllers: [
    HealthController,
    OrganizationsController,
    ProjectsController,
    ApiKeysController,
    EndpointsController,
    EventsController,
    DeliveriesController,
    ReplaysController,
    AnalyticsController,
    AuditController,
  ],
  providers: [
    AuditService,
    MetricsService,
    OrganizationsService,
    MembersService,
    ProjectsService,
    ApiKeysService,
    EndpointsService,
    EventsService,
    DeliveriesService,
    ReplaysService,
    AnalyticsService,
  ],
})
export class AppModule {}
