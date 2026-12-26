import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type Actor,
  CurrentAccess,
  CurrentActor,
  type OrganizationAccess,
  RequireRole,
} from '../auth/request-context.js';
import {
  type CreateEndpointInput,
  createEndpointSchema,
  type RotateSecretInput,
  rotateSecretSchema,
  type UpdateEndpointInput,
  updateEndpointSchema,
} from './endpoints.schemas.js';
import { EndpointsService } from './endpoints.service.js';

@ApiTags('endpoints')
@ApiBearerAuth()
@Controller('v1/projects/:projectId/endpoints')
export class EndpointsController {
  constructor(private readonly endpoints: EndpointsService) {}

  @RequireRole('developer')
  @Post()
  create(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Body({ schema: createEndpointSchema }) input: CreateEndpointInput,
  ) {
    return this.endpoints.create(actor, organizationId, projectId, input);
  }

  @RequireRole('viewer')
  @Get()
  list(@Param('projectId') projectId: string) {
    return this.endpoints.list(projectId);
  }

  @RequireRole('viewer')
  @Get(':endpointId')
  get(
    @Param('projectId') projectId: string,
    @Param('endpointId', ParseUUIDPipe) id: string,
  ) {
    return this.endpoints.get(projectId, id);
  }

  @RequireRole('developer')
  @Patch(':endpointId')
  update(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Param('endpointId', ParseUUIDPipe) id: string,
    @Body({ schema: updateEndpointSchema }) input: UpdateEndpointInput,
  ) {
    return this.endpoints.update(actor, organizationId, projectId, id, input);
  }

  /** Returns the new signing secret, once. The old one stays valid for a while. */
  @RequireRole('developer')
  @HttpCode(200)
  @Post(':endpointId/rotate-secret')
  rotateSecret(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Param('endpointId', ParseUUIDPipe) id: string,
    @Body({ schema: rotateSecretSchema }) { overlapHours }: RotateSecretInput,
  ) {
    return this.endpoints.rotateSecret(
      actor,
      organizationId,
      projectId,
      id,
      overlapHours,
    );
  }

  @RequireRole('developer')
  @HttpCode(204)
  @Delete(':endpointId')
  delete(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('projectId') projectId: string,
    @Param('endpointId', ParseUUIDPipe) id: string,
  ) {
    return this.endpoints.delete(actor, organizationId, projectId, id);
  }
}
