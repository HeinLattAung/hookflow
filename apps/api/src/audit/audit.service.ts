import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { pageQuery, pageSchema, toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';

/** What a person looks for, and the target types that belong to it. */
const ABOUT = {
  members: ['user'],
  projects: ['project', 'organization'],
  endpoints: ['endpoint'],
  api_keys: ['api_key'],
  replays: ['delivery', 'replay_request'],
} as const;

export const auditQuerySchema = pageSchema.extend({
  about: z
    .enum(Object.keys(ABOUT) as [keyof typeof ABOUT, ...(keyof typeof ABOUT)[]])
    .optional(),
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** With the names of today, because an ID says nothing to a reader. */
  async list(organizationId: string, { about, ...page }: AuditQuery) {
    const { where, ...rest } = pageQuery(page);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...where,
        organizationId,
        targetType: about && { in: [...ABOUT[about]] },
      },
      include: {
        user: { select: { name: true, email: true } },
        project: { select: { name: true } },
      },
      ...rest,
    });
    const { data, nextCursor } = toPage(rows, page.limit);
    const names = await this.targetNames(data);
    return {
      data: data.map(({ user, project, ...entry }) => ({
        ...entry,
        actor: user,
        projectName: project?.name ?? null,
        targetName: names.get(entry.targetId ?? '') ?? null,
      })),
      nextCursor,
    };
  }

  /** One query for each kind of target on the page, deleted ones included. */
  private async targetNames(
    entries: {
      projectId: string | null;
      targetType: string;
      targetId: string | null;
    }[],
  ): Promise<Map<string, string>> {
    // The keys of these tables start with the project.
    const find = (type: string) => {
      const some = entries.filter(({ targetType }) => targetType === type);
      return {
        projectId: { in: unique(some.map(({ projectId }) => projectId)) },
        id: { in: unique(some.map(({ targetId }) => targetId)) },
      };
    };
    const [users, projects, endpoints, apiKeys, deliveries] = await Promise.all(
      [
        this.prisma.user.findMany({
          where: { id: find('user').id },
          select: { id: true, name: true },
        }),
        this.prisma.project.findMany({
          where: { id: find('project').id },
          select: { id: true, name: true },
        }),
        this.prisma.endpoint.findMany({
          where: find('endpoint'),
          select: { id: true, url: true },
        }),
        this.prisma.apiKey.findMany({
          where: find('api_key'),
          select: { id: true, name: true },
        }),
        this.prisma.eventDelivery.findMany({
          where: find('delivery'),
          select: { id: true, event: { select: { eventType: true } } },
        }),
      ],
    );
    return new Map([
      ...[...users, ...projects, ...apiKeys].map(
        ({ id, name }) => [id, name] as const,
      ),
      ...endpoints.map(({ id, url }) => [id, url] as const),
      ...deliveries.map(({ id, event }) => [id, event.eventType] as const),
    ]);
  }
}

const unique = (ids: (string | null)[]) => [
  ...new Set(ids.filter((id) => id !== null)),
];
