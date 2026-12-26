import { type DeliveryStatus, Prisma } from '@hookflow/database';
import { Injectable, NotFoundException } from '@nestjs/common';
import { toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { ListDeliveriesInput } from './deliveries.schemas.js';

interface DeliveryRow {
  id: string;
  eventId: string;
  eventType: string;
  endpointId: string;
  replayRequestId: string | null;
  status: DeliveryStatus;
  attemptCount: number;
  /** When each finished attempt started. */
  attemptTimes: Date[];
  nextAttemptAt: Date | null;
  createdAt: Date;
  finishedAt: Date | null;
}

@Injectable()
export class DeliveriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Raw SQL, because Prisma cannot compare a row with others of its table. */
  async list(projectId: string, input: ListDeliveriesInput) {
    const { status, endpointId, eventId, latest, cursor, limit } = input;
    const conditions = [
      Prisma.sql`d.project_id = ${projectId}::uuid`,
      status && Prisma.sql`d.status = ${status}::delivery_status`,
      endpointId && Prisma.sql`d.endpoint_id = ${endpointId}::uuid`,
      eventId && Prisma.sql`d.event_id = ${eventId}::uuid`,
      cursor && Prisma.sql`d.id < ${cursor}::uuid`,
      latest &&
        Prisma.sql`NOT EXISTS (
          SELECT 1 FROM event_deliveries AS newer
          WHERE newer.project_id = d.project_id AND newer.event_id = d.event_id
            AND newer.endpoint_id = d.endpoint_id AND newer.id > d.id)`,
    ].filter((condition) => typeof condition === 'object');
    const rows = await this.prisma.$queryRaw<DeliveryRow[]>`
      SELECT d.id, d.event_id AS "eventId", e.event_type AS "eventType",
        d.endpoint_id AS "endpointId", d.replay_request_id AS "replayRequestId",
        d.status::text, d.attempt_count AS "attemptCount",
        ARRAY(
          SELECT a.started_at FROM delivery_attempts AS a
          WHERE a.project_id = d.project_id AND a.delivery_id = d.id
          ORDER BY a.attempt_number) AS "attemptTimes",
        d.next_attempt_at AS "nextAttemptAt", d.created_at AS "createdAt",
        d.finished_at AS "finishedAt"
      FROM event_deliveries AS d
      JOIN events AS e ON e.project_id = d.project_id AND e.id = d.event_id
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY d.id DESC
      LIMIT ${limit + 1}`;
    return toPage(rows, limit);
  }

  async get(projectId: string, id: string) {
    const delivery = await this.prisma.eventDelivery.findUnique({
      where: { projectId_id: { projectId, id } },
      select: {
        id: true,
        eventId: true,
        event: { select: { eventType: true } },
        endpointId: true,
        replayRequestId: true,
        status: true,
        attemptCount: true,
        nextAttemptAt: true,
        createdAt: true,
        finishedAt: true,
        attempts: {
          select: {
            attemptNumber: true,
            startedAt: true,
            durationMs: true,
            responseStatus: true,
            responseBody: true,
            errorCode: true,
          },
          orderBy: { attemptNumber: 'asc' },
        },
      },
    });
    if (!delivery) throw new NotFoundException();
    const { event, ...rest } = delivery;
    return { ...rest, eventType: event.eventType };
  }
}
