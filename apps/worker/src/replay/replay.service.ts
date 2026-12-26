import type { ReplayFilter } from '@hookflow/shared';
import { Injectable } from '@nestjs/common';
import { BackgroundLoop } from '../common/background-loop.js';
import { PrismaService } from '../database/prisma.service.js';

const BATCH_SIZE = 500;
const IDLE_MS = 1000;

/** Carries out bulk replays, one batch per transaction. */
@Injectable()
export class ReplayService extends BackgroundLoop {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  protected async runOnce(): Promise<number> {
    return (await this.runBatch()) ? 0 : IDLE_MS;
  }

  /**
   * Creates the next batch of new deliveries, and returns false if no replay is
   * waiting. The progress marker is saved with the batch, so after a crash the
   * next worker continues exactly where the last one stopped.
   */
  runBatch(): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        const [request] = await tx.$queryRaw<
          {
            projectId: string;
            id: string;
            filter: ReplayFilter;
            lastDeliveryId: string | null;
            createdAt: Date;
          }[]
        >`
          SELECT project_id AS "projectId", id, filter,
            last_delivery_id AS "lastDeliveryId", created_at AS "createdAt"
          FROM replay_requests
          WHERE status IN ('pending', 'running')
          ORDER BY id
          LIMIT 1
          FOR UPDATE SKIP LOCKED`;
        if (!request) return false;

        const { projectId, id, filter, lastDeliveryId, createdAt } = request;
        // A dead delivery with a newer one for the same event and endpoint was
        // replayed before, so it is left out.
        const dead = await tx.$queryRaw<
          { id: string; eventId: string; endpointId: string }[]
        >`
          SELECT d.id, d.event_id AS "eventId", d.endpoint_id AS "endpointId"
          FROM event_deliveries AS d
          JOIN endpoints AS t ON t.project_id = d.project_id AND t.id = d.endpoint_id
          JOIN events AS e ON e.project_id = d.project_id AND e.id = d.event_id
          WHERE d.project_id = ${projectId}::uuid AND d.status = 'dead'
            AND d.finished_at <= ${createdAt}
            AND (${lastDeliveryId}::uuid IS NULL OR d.id > ${lastDeliveryId}::uuid)
            AND t.enabled AND t.deleted_at IS NULL
            AND (${filter.endpointId ?? null}::uuid IS NULL OR d.endpoint_id = ${filter.endpointId ?? null}::uuid)
            AND (${filter.eventType ?? null}::text IS NULL OR e.event_type = ${filter.eventType ?? null})
            AND (${filter.createdAfter ?? null}::timestamptz IS NULL OR e.created_at >= ${filter.createdAfter ?? null}::timestamptz)
            AND (${filter.createdBefore ?? null}::timestamptz IS NULL OR e.created_at < ${filter.createdBefore ?? null}::timestamptz)
            AND NOT EXISTS (
              SELECT 1 FROM event_deliveries AS newer
              WHERE newer.project_id = d.project_id AND newer.event_id = d.event_id
                AND newer.endpoint_id = d.endpoint_id AND newer.id > d.id
            )
          ORDER BY d.id
          LIMIT ${BATCH_SIZE}`;

        const created = await tx.eventDelivery.createManyAndReturn({
          data: dead.map(({ eventId, endpointId }) => ({
            projectId,
            eventId,
            endpointId,
            replayRequestId: id,
          })),
          select: { id: true },
        });
        await tx.outboxEvent.createMany({
          data: created.map((delivery) => ({
            projectId,
            deliveryId: delivery.id,
          })),
        });

        const finished = dead.length < BATCH_SIZE;
        await tx.replayRequest.update({
          where: { projectId_id: { projectId, id } },
          data: {
            status: finished ? 'completed' : 'running',
            lastDeliveryId: dead.at(-1)?.id ?? lastDeliveryId,
            finishedAt: finished ? new Date() : null,
          },
        });
        return true;
      },
      { timeout: 15_000 },
    );
  }
}
