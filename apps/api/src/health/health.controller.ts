import {
  Controller,
  Get,
  Inject,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../auth/request-context.js';
import { PrismaService } from '../database/prisma.service.js';

const statusSchema = {
  schema: { type: 'object', properties: { status: { type: 'string' } } },
};

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Liveness: the process responds. It says nothing about its dependencies. */
  @Get()
  @ApiOkResponse(statusSchema)
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /**
   * Readiness: the API can serve requests. Redis is left out on purpose, because
   * the API must keep accepting events while Redis is down.
   */
  @Get('ready')
  @ApiOkResponse(statusSchema)
  @ApiServiceUnavailableResponse({ description: 'PostgreSQL is unreachable' })
  async ready(): Promise<{ status: 'ok' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      this.logger.error('PostgreSQL is unreachable', error);
      throw new ServiceUnavailableException('PostgreSQL is unreachable');
    }
    return { status: 'ok' };
  }
}
