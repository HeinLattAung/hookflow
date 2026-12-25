import type { Prisma } from '@hookflow/database';
import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { recordAudit } from '../audit/audit.js';
import type { Actor } from '../auth/request-context.js';
import { conflictOnDuplicate } from '../common/conflict.js';
import { nameSchema, slugSchema } from '../common/schemas.js';
import { PrismaService } from '../database/prisma.service.js';

export const createProjectSchema = z.strictObject({
  name: nameSchema,
  slug: slugSchema,
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const renameProjectSchema = z.strictObject({ name: nameSchema });
export type RenameProjectInput = z.infer<typeof renameProjectSchema>;

const publicFields = {
  id: true,
  organizationId: true,
  name: true,
  slug: true,
  createdAt: true,
} satisfies Prisma.ProjectSelect;

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  create(actor: Actor, organizationId: string, input: CreateProjectInput) {
    return conflictOnDuplicate(
      this.prisma.$transaction(async (tx) => {
        const project = await tx.project.create({
          data: { ...input, organizationId },
          select: publicFields,
        });
        await recordAudit(tx, actor, {
          organizationId,
          projectId: project.id,
          action: 'project.created',
          targetType: 'project',
          targetId: project.id,
        });
        return project;
      }),
      'This organization already has a project with this slug',
    );
  }

  list(organizationId: string) {
    return this.prisma.project.findMany({
      where: { organizationId, deletedAt: null },
      select: publicFields,
      orderBy: { id: 'asc' },
    });
  }

  async get(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id, deletedAt: null },
      select: publicFields,
    });
    if (!project) throw new NotFoundException();
    return project;
  }

  rename(actor: Actor, id: string, name: string) {
    return this.change(actor, id, { name }, 'project.renamed', { name });
  }

  /** A soft delete. The project's API keys stop working at once. */
  async delete(actor: Actor, id: string): Promise<void> {
    await this.change(actor, id, { deletedAt: new Date() }, 'project.deleted');
  }

  private change(
    actor: Actor,
    id: string,
    data: Prisma.ProjectUpdateManyMutationInput,
    action: string,
    metadata?: Prisma.InputJsonObject,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const [project] = await tx.project.updateManyAndReturn({
        where: { id, deletedAt: null },
        data,
        select: publicFields,
      });
      if (!project) throw new NotFoundException();
      await recordAudit(tx, actor, {
        organizationId: project.organizationId,
        projectId: id,
        action,
        targetType: 'project',
        targetId: id,
        metadata,
      });
      return project;
    });
  }
}
