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
import { MembersService } from './members.service.js';
import {
  type AddMemberInput,
  addMemberSchema,
  type ChangeRoleInput,
  changeRoleSchema,
  type CreateOrganizationInput,
  createOrganizationSchema,
} from './organizations.schemas.js';
import { OrganizationsService } from './organizations.service.js';

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('v1/organizations')
export class OrganizationsController {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly members: MembersService,
  ) {}

  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Body({ schema: createOrganizationSchema }) input: CreateOrganizationInput,
  ) {
    return this.organizations.create(actor, input);
  }

  @Get()
  list(@CurrentActor() { userId }: Actor) {
    return this.organizations.list(userId);
  }

  @RequireRole('viewer')
  @Get(':organizationId')
  async get(@CurrentAccess() { organizationId, role }: OrganizationAccess) {
    return { ...(await this.organizations.get(organizationId)), role };
  }

  @RequireRole('viewer')
  @Get(':organizationId/members')
  listMembers(@CurrentAccess() { organizationId }: OrganizationAccess) {
    return this.members.list(organizationId);
  }

  @RequireRole('admin')
  @Post(':organizationId/members')
  addMember(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Body({ schema: addMemberSchema }) input: AddMemberInput,
  ) {
    return this.members.add(actor, organizationId, input);
  }

  @RequireRole('admin')
  @Patch(':organizationId/members/:userId')
  changeRole(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body({ schema: changeRoleSchema }) { role }: ChangeRoleInput,
  ) {
    return this.members.changeRole(actor, organizationId, userId, role);
  }

  /** Viewer is enough here because any member may leave. The service checks the rest. */
  @RequireRole('viewer')
  @HttpCode(204)
  @Delete(':organizationId/members/:userId')
  removeMember(
    @CurrentActor() actor: Actor,
    @CurrentAccess() { organizationId }: OrganizationAccess,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.members.remove(actor, organizationId, userId);
  }
}
