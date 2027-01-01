import type { DeliveryStatus, Prisma } from '@hookflow/database';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { recordAudit } from '../audit/audit.js';
import type { Actor } from '../auth/request-context.js';
import { type PageInput, pageQuery, toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { ReplayFilterInput } from './replays.schemas.js';

const publicFields = {
  id: true,
  filter: true,
  status: true,
  createdAt: true,
  finishedAt: true,
} satisfies Prisma.ReplayRequestSelect;

@Injectable()
export class ReplaysService {
  constructor(private readonly prisma: PrismaService) {}

  /** The old delivery stays as it was. The new one has its own five attempts. */
  replayOne(
    actor: Actor,
    organizationId: string,
    projectId: string,
    deliveryId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const delivery = await tx.eventDelivery.findUnique({
        where: { projectId_id: { projectId, id: deliveryId } },
        select: {
          eventId: true,
          endpointId: true,
          endpoint: { select: { enabled: true, deletedAt: true } },
        },
      });
      if (!delivery) throw new NotFoundException();
      const { eventId, endpointId, endpoint } = delivery;
      if (!endpoint.enabled || endpoint.deletedAt) {
        throw new ConflictException('The endpoint is disabled or deleted');
      }

      // One replay of an event at a time, so a double click sends it once.
      await tx.$executeRaw`
        SELECT 1 FROM events
        WHERE project_id = ${projectId}::uuid AND id = ${eventId}::uuid
        FOR NO KEY UPDATE`;
      const unfinished = await tx.eventDelivery.count({
        where: {
          projectId,
          eventId,
          endpointId,
          status: { in: ['pending', 'processing'] },
        },
      });
      if (unfinished > 0) {
        throw new ConflictException(
          'This event is already on its way to the endpoint',
        );
      }

      const replay = await tx.replayRequest.create({
        data: {
          projectId,
          requestedByUser: actor.userId,
          filter: { deliveryId },
          status: 'completed',
          finishedAt: new Date(),
        },
        select: { id: true },
      });
      const created = await tx.eventDelivery.create({
        data: { projectId, eventId, endpointId, replayRequestId: replay.id },
        select: { id: true, status: true },
      });
      await tx.outboxEvent.create({
        data: { projectId, deliveryId: created.id },
      });
      await recordAudit(tx, actor, {
        organizationId,
        projectId,
        action: 'delivery.replayed',
        targetType: 'delivery',
        targetId: deliveryId,
        metadata: { newDeliveryId: created.id },
      });
      return { replayId: replay.id, deliveryId: created.id };
    });
  }

  /** Only saves the request. The worker creates the deliveries in batches. */
  replayDead(
    actor: Actor,
    organizationId: string,
    projectId: string,
    filter: ReplayFilterInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Overlapping replays could send an event twice, so they run one by one.
      await tx.$executeRaw`SELECT 1 FROM projects WHERE id = ${projectId}::uuid FOR NO KEY UPDATE`;
      const running = await tx.replayRequest.count({
        where: { projectId, status: { in: ['pending', 'running'] } },
      });
      if (running > 0) {
        throw new ConflictException('Another replay is still running');
      }
      const replay = await tx.replayRequest.create({
        data: { projectId, requestedByUser: actor.userId, filter },
        select: publicFields,
      });
      await recordAudit(tx, actor, {
        organizationId,
        projectId,
        action: 'replay.created',
        targetType: 'replay_request',
        targetId: replay.id,
        metadata: filter,
      });
      return replay;
    });
  }

  async list(projectId: string, page: PageInput) {
    const { where, ...rest } = pageQuery(page);
    const rows = await this.prisma.replayRequest.findMany({
      where: { ...where, projectId },
      select: publicFields,
      ...rest,
    });
    const counts = await this.countsOf(
      projectId,
      rows.map(({ id }) => id),
    );
    return toPage(
      rows.map((row) => ({ ...row, deliveries: counts.get(row.id) ?? {} })),
      page.limit,
    );
  }

  async get(projectId: string, id: string) {
    const replay = await this.prisma.replayRequest.findUnique({
      where: { projectId_id: { projectId, id } },
      select: publicFields,
    });
    if (!replay) throw new NotFoundException();
    const counts = await this.countsOf(projectId, [id]);
    return { ...replay, deliveries: counts.get(id) ?? {} };
  }

  /** How many deliveries of each replay are in each status. */
  private async countsOf(projectId: string, ids: string[]) {
    const counts = await this.prisma.eventDelivery.groupBy({
      by: ['replayRequestId', 'status'],
      where: { projectId, replayRequestId: { in: ids } },
      _count: true,
    });
    const byReplay = new Map<string, Partial<Record<DeliveryStatus, number>>>();
    for (const { replayRequestId, status, _count } of counts) {
      byReplay.set(replayRequestId!, {
        ...byReplay.get(replayRequestId!),
        [status]: _count,
      });
    }
    return byReplay;
  }
}
