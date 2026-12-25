import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type Actor,
  ApiKeyAuth,
  type ApiKeyIdentity,
  CurrentAccess,
  CurrentActor,
  CurrentApiKey,
  type OrganizationAccess,
  RequireRole,
} from '../auth/request-context.js';
import {
  ApiKeysService,
  type CreateApiKeyInput,
  createApiKeySchema,
} from './api-keys.service.js';

@ApiTags('API keys')
@ApiBearerAuth()
@Controller('v1')
export class ApiKeysController {
  constructor(private readonly apiKeys: ApiKeysService) {}

  @RequireRole('admin')
  @Post('projects/:projectId/api-keys')
  create(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Body({ schema: createApiKeySchema }) input: CreateApiKeyInput,
  ) {
    return this.apiKeys.create(actor, organizationId, projectId, input);
  }

  @RequireRole('viewer')
  @Get('projects/:projectId/api-keys')
  list(@Param('projectId') projectId: string) {
    return this.apiKeys.list(projectId);
  }

  @RequireRole('admin')
  @HttpCode(204)
  @Delete('projects/:projectId/api-keys/:apiKeyId')
  revoke(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Param('apiKeyId', ParseUUIDPipe) id: string,
  ) {
    return this.apiKeys.revoke(actor, organizationId, projectId, id);
  }

  /** Lets an integration check its key. Authenticate with the key itself. */
  @ApiKeyAuth()
  @Get('api-key')
  current(@CurrentApiKey() apiKey: ApiKeyIdentity) {
    return apiKey;
  }
}
