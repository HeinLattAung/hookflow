import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequireRole } from '../auth/request-context.js';
import { Compress } from '../common/compress.js';
import {
  type ListDeliveriesInput,
  listDeliveriesSchema,
} from './deliveries.schemas.js';
import { DeliveriesService } from './deliveries.service.js';

@ApiTags('deliveries')
@ApiBearerAuth()
@Controller('v1/projects/:projectId/deliveries')
export class DeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  /** Newest first. The dead letters are status=dead&latest=true. */
  @RequireRole('viewer')
  @UseInterceptors(Compress)
  @Get()
  list(
    @Param('projectId') projectId: string,
    @Query({ schema: listDeliveriesSchema }) query: ListDeliveriesInput,
  ) {
    return this.deliveries.list(projectId, query);
  }

  /** One event's delivery to one endpoint, with every attempt so far. */
  @RequireRole('viewer')
  @Get(':deliveryId')
  get(
    @Param('projectId') projectId: string,
    @Param('deliveryId', ParseUUIDPipe) id: string,
  ) {
    return this.deliveries.get(projectId, id);
  }
}
