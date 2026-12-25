import type { MemberRole, Prisma } from '@hookflow/database';
import { Injectable } from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import type { Actor } from '../auth/request-context.js';
import { conflictOnDuplicate } from '../common/conflict.js';
import { PrismaService } from '../database/prisma.service.js';
import type { CreateOrganizationInput } from './organizations.schemas.js';

const publicFields = {
  id: true,
  name: true,
  slug: true,
  createdAt: true,
} satisfies Prisma.OrganizationSelect;

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  create(actor: Actor, input: CreateOrganizationInput) {
    return conflictOnDuplicate(
      this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.create({
          data: input,
          select: publicFields,
        });
        const { id: organizationId } = organization;
        const role: MemberRole = 'owner';
        await tx.organizationMember.create({
          data: { organizationId, userId: actor.userId, role },
        });
        await recordAudit(tx, actor, {
          organizationId,
          action: 'organization.created',
          targetType: 'organization',
          targetId: organizationId,
        });
        return { ...organization, role };
      }),
      'This organization slug is taken',
    );
  }

  async list(userId: string) {
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
      select: { role: true, organization: { select: publicFields } },
      orderBy: { organizationId: 'asc' },
    });
    return memberships.map(({ role, organization }) => ({
      ...organization,
      role,
    }));
  }

  get(id: string) {
    return this.prisma.organization.findUniqueOrThrow({
      where: { id },
      select: publicFields,
    });
  }
}
