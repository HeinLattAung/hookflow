import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequireRole } from '../auth/request-context.js';
import { Compress } from '../common/compress.js';
import {
  type AnalyticsInput,
  AnalyticsService,
  analyticsSchema,
} from './analytics.service.js';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('v1/projects/:projectId/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /** Events, delivery results and response times, in total and over time. */
  @RequireRole('viewer')
  @UseInterceptors(Compress)
  @Get()
  get(
    @Param('projectId') projectId: string,
    @Query({ schema: analyticsSchema }) query: AnalyticsInput,
  ) {
    return this.analytics.get(projectId, query);
  }

  /** Failures that nobody has sent again, for each endpoint. */
  @RequireRole('viewer')
  @Get('open-failures')
  openFailures(@Param('projectId') projectId: string) {
    return this.analytics.openFailures(projectId);
  }
}
