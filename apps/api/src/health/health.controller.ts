import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller('health')
export class HealthController {
  /** Liveness only: it says the process responds, not that its dependencies do. */
  @Get()
  @ApiOkResponse({
    schema: { type: 'object', properties: { status: { type: 'string' } } },
  })
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
