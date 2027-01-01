import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ApiKeyAuth,
  type ApiKeyIdentity,
  CurrentApiKey,
  RequireRole,
} from '../auth/request-context.js';
import { Compress } from '../common/compress.js';
import {
  type ListEventsInput,
  listEventsSchema,
  type SendEventInput,
  sendEventSchema,
} from './events.schemas.js';
import { EventsService } from './events.service.js';
import { IdempotencyKey, RawBodyText } from './request-parts.js';

@ApiTags('events')
@ApiBearerAuth()
@Controller('v1')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  /**
   * Sends an event. Authenticate with an API key. Repeating a request with the
   * same Idempotency-Key within 24 hours returns the original event.
   */
  @ApiKeyAuth()
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @HttpCode(202)
  @Post('events')
  async send(
    @CurrentApiKey() { projectId }: ApiKeyIdentity,
    @Body({ schema: sendEventSchema }) { eventType }: SendEventInput,
    @RawBodyText() rawBody: string,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { eventId, replayed } = await this.events.accept(
      projectId,
      eventType,
      rawBody,
      idempotencyKey,
    );
    if (replayed) response.setHeader('Idempotency-Replayed', 'true');
    return { eventId, status: 'accepted' };
  }

  @RequireRole('viewer')
  @UseInterceptors(Compress)
  @Get('projects/:projectId/events')
  list(
    @Param('projectId') projectId: string,
    @Query({ schema: listEventsSchema }) query: ListEventsInput,
  ) {
    return this.events.list(projectId, query);
  }

  /** The event with its exact data and the state of each delivery. */
  @RequireRole('viewer')
  @Header('Content-Type', 'application/json; charset=utf-8')
  @Get('projects/:projectId/events/:eventId')
  get(
    @Param('projectId') projectId: string,
    @Param('eventId', ParseUUIDPipe) id: string,
  ) {
    return this.events.getAsJson(projectId, id);
  }
}
