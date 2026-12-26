import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type Actor,
  CurrentAccess,
  CurrentActor,
  type OrganizationAccess,
  RequireRole,
} from '../auth/request-context.js';
import { type PageInput, pageSchema } from '../common/pagination.js';
import {
  type ReplayFilterInput,
  replayFilterSchema,
} from './replays.schemas.js';
import { ReplaysService } from './replays.service.js';

@ApiTags('replays')
@ApiBearerAuth()
@Controller('v1/projects/:projectId')
export class ReplaysController {
  constructor(private readonly replays: ReplaysService) {}

  /** Sends one finished delivery again, as a new delivery. */
  @RequireRole('developer')
  @HttpCode(202)
  @Post('deliveries/:deliveryId/replay')
  replayOne(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Param('deliveryId', ParseUUIDPipe) deliveryId: string,
  ) {
    return this.replays.replayOne(actor, organizationId, projectId, deliveryId);
  }

  /** Sends all matching dead letters again, in the background. */
  @RequireRole('developer')
  @HttpCode(202)
  @Post('replays')
  replayDead(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Body({ schema: replayFilterSchema }) filter: ReplayFilterInput,
  ) {
    return this.replays.replayDead(actor, organizationId, projectId, filter);
  }

  @RequireRole('viewer')
  @Get('replays')
  list(
    @Param('projectId') projectId: string,
    @Query({ schema: pageSchema }) page: PageInput,
  ) {
    return this.replays.list(projectId, page);
  }

  /** A replay, with the number of its deliveries in each status. */
  @RequireRole('viewer')
  @Get('replays/:replayId')
  get(
    @Param('projectId') projectId: string,
    @Param('replayId', ParseUUIDPipe) id: string,
  ) {
    return this.replays.get(projectId, id);
  }
}
