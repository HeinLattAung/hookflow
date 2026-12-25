import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentAccess,
  type OrganizationAccess,
  RequireRole,
} from '../auth/request-context.js';
import {
  type PageInput,
  pageQuery,
  pageSchema,
  toPage,
} from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';

@ApiTags('audit logs')
@ApiBearerAuth()
@Controller('v1/organizations/:organizationId/audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @RequireRole('admin')
  @Get()
  async list(
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Query({ schema: pageSchema }) page: PageInput,
  ) {
    const { where, ...rest } = pageQuery(page);
    const rows = await this.prisma.auditLog.findMany({
      where: { ...where, organizationId },
      ...rest,
    });
    return toPage(rows, page.limit);
  }
}
