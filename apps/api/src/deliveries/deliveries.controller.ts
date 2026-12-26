import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequireRole } from '../auth/request-context.js';
import { PrismaService } from '../database/prisma.service.js';

@ApiTags('deliveries')
@ApiBearerAuth()
@Controller('v1/projects/:projectId/deliveries')
export class DeliveriesController {
  constructor(private readonly prisma: PrismaService) {}

  /** One event's delivery to one endpoint, with every attempt so far. */
  @RequireRole('viewer')
  @Get(':deliveryId')
  async get(
    @Param('projectId') projectId: string,
    @Param('deliveryId', ParseUUIDPipe) id: string,
  ) {
    const delivery = await this.prisma.eventDelivery.findUnique({
      where: { projectId_id: { projectId, id } },
      select: {
        id: true,
        eventId: true,
        endpointId: true,
        status: true,
        attemptCount: true,
        nextAttemptAt: true,
        createdAt: true,
        finishedAt: true,
        attempts: {
          select: {
            attemptNumber: true,
            startedAt: true,
            durationMs: true,
            responseStatus: true,
            responseBody: true,
            errorCode: true,
          },
          orderBy: { attemptNumber: 'asc' },
        },
      },
    });
    if (!delivery) throw new NotFoundException();
    return delivery;
  }
}
