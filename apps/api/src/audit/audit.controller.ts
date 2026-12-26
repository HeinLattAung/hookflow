import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentAccess,
  type OrganizationAccess,
  RequireRole,
} from '../auth/request-context.js';
import {
  type AuditQuery,
  auditQuerySchema,
  AuditService,
} from './audit.service.js';

@ApiTags('audit logs')
@ApiBearerAuth()
@Controller('v1/organizations/:organizationId/audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @RequireRole('admin')
  @Get()
  list(
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Query({ schema: auditQuerySchema }) query: AuditQuery,
  ) {
    return this.audit.list(organizationId, query);
  }
}
