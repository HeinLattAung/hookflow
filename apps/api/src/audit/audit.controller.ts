import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  CurrentAccess,
  type OrganizationAccess,
  RequireRole,
} from '../auth/request-context.js';
import { PrismaService } from '../database/prisma.service.js';

const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.uuid().optional(),
});

@ApiTags('audit logs')
@ApiBearerAuth()
@Controller('v1/organizations/:organizationId/audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest first. Pass nextCursor as cursor to get the next page. */
  @RequireRole('admin')
  @Get()
  async list(
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Query({ schema: pageSchema })
    { limit, cursor }: z.infer<typeof pageSchema>,
  ) {
    const rows = await this.prisma.auditLog.findMany({
      where: { organizationId, id: cursor ? { lt: cursor } : undefined },
      orderBy: { id: 'desc' },
      take: limit + 1, // one extra row tells whether another page exists
    });
    const data = rows.slice(0, limit);
    return {
      data,
      nextCursor: rows.length > limit ? data.at(-1)?.id : null,
    };
  }
}
