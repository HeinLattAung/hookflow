import { resolve } from 'node:path';
import { parseApiEnv } from '@hookflow/config';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ApiKeysController } from './api-keys/api-keys.controller.js';
import { ApiKeysService } from './api-keys/api-keys.service.js';
import { AuditController } from './audit/audit.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { MembersService } from './organizations/members.service.js';
import { OrganizationsController } from './organizations/organizations.controller.js';
import { OrganizationsService } from './organizations/organizations.service.js';
import { ProjectsController } from './projects/projects.controller.js';
import { ProjectsService } from './projects/projects.service.js';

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
    AuditController,
  ],
  providers: [
    OrganizationsService,
    MembersService,
    ProjectsService,
    ApiKeysService,
  ],
})
export class AppModule {}
