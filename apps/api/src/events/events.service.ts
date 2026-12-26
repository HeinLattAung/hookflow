import { Prisma } from '@hookflow/database';
import { ALL_EVENTS } from '@hookflow/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';
import { sha256 } from '../auth/tokens.js';
import { pageQuery, toPage } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import type { ListEventsInput } from './events.schemas.js';

const IDEMPOTENCY_KEY_MS = 24 * 60 * 60 * 1000;

export interface AcceptedEvent {
  eventId: string;
  /** True when the idempotency key was already used, so nothing new was saved. */
  replayed: boolean;
}

const publicFields = {
  id: true,
  eventType: true,
  createdAt: true,
} satisfies Prisma.EventSelect;

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Saves the event, a delivery per subscribed endpoint and their outbox rows in
   * one transaction. Nothing here touches Redis or a customer's server, so an
   * accepted event is safe whatever happens next.
   */
  accept(
    projectId: string,
    eventType: string,
    rawBody: string,
    idempotencyKey?: string,
  ): Promise<AcceptedEvent> {
    return this.prisma.$transaction(async (tx) => {
      const eventId = uuidv7();
      if (idempotencyKey !== undefined) {
        const original = await this.claimKey(
          tx,
          projectId,
          idempotencyKey,
          sha256(rawBody),
          eventId,
        );
        if (original) return { eventId: original, replayed: true };
      }

      await this.insertEvent(tx, projectId, eventId, eventType, rawBody);

      const endpoints = await tx.endpoint.findMany({
        where: {
          projectId,
          enabled: true,
          deletedAt: null,
          subscribedEvents: { hasSome: [eventType, ALL_EVENTS] },
        },
        select: { id: true },
      });
      const deliveries = endpoints.map((endpoint) => ({
        projectId,
        id: uuidv7(),
        eventId,
        endpointId: endpoint.id,
      }));
      await tx.eventDelivery.createMany({ data: deliveries });
      await tx.outboxEvent.createMany({
        data: deliveries.map(({ id }) => ({ projectId, deliveryId: id })),
      });
      return { eventId, replayed: false };
    });
  }

  /** With the status of each delivery, for an overview. */
  async list(projectId: string, { eventType, ...page }: ListEventsInput) {
    const { where, ...rest } = pageQuery(page);
    const rows = await this.prisma.event.findMany({
      where: { ...where, projectId, eventType },
      select: { ...publicFields, deliveries: { select: { status: true } } },
      ...rest,
    });
    return toPage(rows, page.limit);
  }

  /** Returns JSON text, because parsing the payload would corrupt large numbers. */
  async getAsJson(projectId: string, id: string): Promise<string> {
    const event = await this.prisma.event.findUnique({
      where: { projectId_id: { projectId, id } },
      select: {
        ...publicFields,
        deliveries: {
          select: {
            id: true,
            endpointId: true,
            status: true,
            attemptCount: true,
            attempts: {
              select: { startedAt: true },
              orderBy: { attemptNumber: 'asc' },
            },
            nextAttemptAt: true,
            finishedAt: true,
          },
          orderBy: { id: 'asc' },
        },
      },
    });
    const [row] = await this.prisma.$queryRaw<{ data: string }[]>`
      SELECT payload::text AS data FROM events
      WHERE project_id = ${projectId}::uuid AND id = ${id}::uuid`;
    if (!event || !row) throw new NotFoundException();
    // The same shape as in the list of deliveries.
    const deliveries = event.deliveries.map(({ attempts, ...delivery }) => ({
      ...delivery,
      attemptTimes: attempts.map(({ startedAt }) => startedAt),
    }));
    const json = JSON.stringify({ ...event, deliveries });
    return `${json.slice(0, -1)},"data":${row.data}}`;
  }

  /**
   * Returns the original event's id if the key is taken. A concurrent request
   * with the same key waits here until the first one commits or fails.
   */
  private async claimKey(
    tx: Prisma.TransactionClient,
    projectId: string,
    key: string,
    requestHash: Uint8Array<ArrayBuffer>,
    eventId: string,
  ): Promise<string | null> {
    const expiresAt = new Date(Date.now() + IDEMPOTENCY_KEY_MS);
    const claimed = await tx.$executeRaw`
      INSERT INTO idempotency_keys AS existing
        (project_id, key, request_hash, event_id, expires_at)
      VALUES (${projectId}::uuid, ${key}, ${requestHash}, ${eventId}::uuid, ${expiresAt})
      ON CONFLICT (project_id, key) DO UPDATE SET
        request_hash = excluded.request_hash,
        event_id = excluded.event_id,
        created_at = now(),
        expires_at = excluded.expires_at
      WHERE existing.expires_at <= now()`;
    if (claimed === 1) return null;

    const existing = await tx.idempotencyKey.findUniqueOrThrow({
      where: { projectId_key: { projectId, key } },
    });
    if (!Buffer.from(existing.requestHash).equals(requestHash)) {
      throw new UnprocessableEntityException(
        'This idempotency key was used with a different request body',
      );
    }
    return existing.eventId;
  }

  /** PostgreSQL extracts "data" from the raw body, which keeps its exact text. */
  private async insertEvent(
    tx: Prisma.TransactionClient,
    projectId: string,
    eventId: string,
    eventType: string,
    rawBody: string,
  ): Promise<void> {
    try {
      await tx.$executeRaw`
        INSERT INTO events (project_id, id, event_type, payload)
        VALUES (${projectId}::uuid, ${eventId}::uuid, ${eventType}, ${rawBody}::json -> 'data')`;
    } catch (error) {
      if (isUnsupportedJson(error)) {
        throw new BadRequestException(
          'data has a NUL character, a broken Unicode escape or too much nesting',
        );
      }
      throw error;
    }
  }
}

/** Valid JSON for JavaScript that PostgreSQL cannot process. */
function isUnsupportedJson(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const { cause } = (error.meta?.driverAdapterError ?? {}) as {
    cause?: { originalCode?: string };
  };
  // untranslatable character, invalid text representation, statement too complex
  return ['22P05', '22P02', '54001'].includes(cause?.originalCode ?? '');
}
