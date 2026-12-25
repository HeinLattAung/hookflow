import type { MemberRole } from '@hookflow/database';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { z } from 'zod';
import { PrismaService } from '../database/prisma.service.js';
import {
  type AuthenticatedRequest,
  type OrganizationAccess,
  REQUIRED_ROLE,
} from './request-context.js';
import { hasRole } from './roles.js';

const uuid = z.uuid();

/**
 * Tenant isolation for routes with :organizationId or :projectId. The role is
 * read on every request, so removing or demoting a member works immediately.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<MemberRole | undefined>(
      REQUIRED_ROLE,
      [context.getHandler(), context.getClass()],
    );
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { organizationId, projectId } = request.params as Record<
      string,
      string | undefined
    >;
    const isTenantRoute =
      organizationId !== undefined || projectId !== undefined;

    if (!required && !isTenantRoute) return true;
    if (!required || !isTenantRoute || !request.userId) {
      // Fail closed: the route forgot its role, its id or its user.
      throw new InternalServerErrorException('Route access is misconfigured');
    }

    const access = await this.findAccess(request.userId, {
      organizationId,
      projectId,
    });
    // 404, not 403: outsiders must not learn which ids exist.
    if (!access) throw new NotFoundException();
    if (!hasRole(access.role, required)) {
      throw new ForbiddenException(`Requires the ${required} role`);
    }
    request.access = access;
    return true;
  }

  private async findAccess(
    userId: string,
    ids: { organizationId?: string; projectId?: string },
  ): Promise<OrganizationAccess | null> {
    if (Object.values(ids).some((id) => id && !uuid.safeParse(id).success)) {
      return null;
    }
    return this.prisma.organizationMember.findFirst({
      where: {
        userId,
        organizationId: ids.organizationId,
        organization: ids.projectId
          ? { projects: { some: { id: ids.projectId, deletedAt: null } } }
          : undefined,
      },
      select: { organizationId: true, role: true },
    });
  }
}
