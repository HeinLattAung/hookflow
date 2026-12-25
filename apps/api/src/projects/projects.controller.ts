import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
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
  type CreateProjectInput,
  createProjectSchema,
  ProjectsService,
  type RenameProjectInput,
  renameProjectSchema,
} from './projects.service.js';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('v1')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @RequireRole('admin')
  @Post('organizations/:organizationId/projects')
  create(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Body({ schema: createProjectSchema }) input: CreateProjectInput,
  ) {
    return this.projects.create(actor, organizationId, input);
  }

  @RequireRole('viewer')
  @Get('organizations/:organizationId/projects')
  list(@CurrentAccess() { organizationId }: OrganizationAccess) {
    return this.projects.list(organizationId);
  }

  @RequireRole('viewer')
  @Get('projects/:projectId')
  get(@Param('projectId') id: string) {
    return this.projects.get(id);
  }

  @RequireRole('admin')
  @Patch('projects/:projectId')
  rename(
    @CurrentActor() actor: Actor,
    @Param('projectId') id: string,
    @Body({ schema: renameProjectSchema }) { name }: RenameProjectInput,
  ) {
    return this.projects.rename(actor, id, name);
  }

  @RequireRole('admin')
  @HttpCode(204)
  @Delete('projects/:projectId')
  delete(@CurrentActor() actor: Actor, @Param('projectId') id: string) {
    return this.projects.delete(actor, id);
  }
}
