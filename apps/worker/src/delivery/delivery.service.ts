import type { WorkerEnv } from '@hookflow/config';
import type { Prisma } from '@hookflow/database';
import {
  type DeliveryJob,
  SecretKeyring,
  signWebhook,
  WEBHOOK_HEADERS,
} from '@hookflow/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetricsService } from '../metrics/metrics.service.js';
import { PrismaService } from '../database/prisma.service.js';
import { isSuccess, retryDelayMs } from './retry-policy.js';
import { type AttemptResult, sendWebhook } from './send-webhook.js';

const TIMEOUT_MS = 10_000;
/** Must outlast the request and saving its result. */
export const LEASE_SECONDS = 60;

interface ClaimedRow {
  status: 'processing' | 'canceled';
  attemptNumber: number;
  endpointId: string;
  url: string;
  eventId: string;
  eventType: string;
  createdAt: Date;
  /** Milliseconds since it was due, by the clock of PostgreSQL. */
  lateMs: number;
  /** The exact JSON text the customer sent. */
  data: string;
}

type Claim = ClaimedRow & { secrets: string[] };

@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);
  private readonly keyring: SecretKeyring;
  private readonly allowPrivate: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly metrics: MetricsService,
    config: ConfigService<WorkerEnv, true>,
  ) {
    this.keyring = SecretKeyring.fromConfig(config);
    this.allowPrivate = config.get('ALLOW_PRIVATE_ENDPOINTS', { infer: true });
  }

  /**
   * Makes one attempt. After a crash between sending and saving, the recovery
   * sweep tries again, so the receiver may get the event a second time.
   *
   * Returns how long the receiver took, or nothing if it was not asked.
   */
  async deliver(
    job: DeliveryJob,
    timeoutMs = TIMEOUT_MS,
  ): Promise<number | undefined> {
    const claim = await this.claim(job);
    if (!claim) return undefined;
    // Retries and slow endpoints wait on purpose, which says nothing about how
    // busy we are.
    if (claim.attemptNumber === 1) {
      this.metrics.firstAttemptDelay.observe(Math.max(claim.lateMs, 0) / 1000);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const body = webhookBody(claim);
    const result = await sendWebhook(
      claim.url,
      {
        'Content-Type': 'application/json',
        'User-Agent': 'HookFlow/1.0',
        [WEBHOOK_HEADERS.eventId]: claim.eventId,
        [WEBHOOK_HEADERS.eventType]: claim.eventType,
        [WEBHOOK_HEADERS.timestamp]: String(timestamp),
        [WEBHOOK_HEADERS.signature]: signWebhook(
          claim.secrets,
          timestamp,
          body,
        ),
      },
      body,
      { timeoutMs, allowPrivate: this.allowPrivate },
    );
    const saved = await this.prisma.$transaction((tx) =>
      this.record(tx, job, claim.attemptNumber, result),
    );
    if (!saved) {
      this.logger.warn(
        `Delivery ${job.deliveryId}: attempt ${claim.attemptNumber} finished too late, its result was dropped`,
      );
      return result.durationMs;
    }
    this.metrics.webhookDuration.observe((result.durationMs ?? 0) / 1000);
    this.count(claim.attemptNumber, result);
    return result.durationMs;
  }

  /**
   * Lets a delivery wait because its endpoint is slow. Like a retry it waits in
   * PostgreSQL, but it does not count as an attempt.
   */
  async postpone(
    { projectId, deliveryId }: DeliveryJob,
    waitMs: number,
  ): Promise<void> {
    await this.prisma.$executeRaw`
      WITH postponed AS (
        UPDATE event_deliveries
        SET next_attempt_at = now() + make_interval(secs => ${waitMs / 1000}::float8)
        WHERE project_id = ${projectId}::uuid AND id = ${deliveryId}::uuid
          AND status = 'pending' AND next_attempt_at <= now()
        RETURNING project_id, id, next_attempt_at
      )
      INSERT INTO outbox_events (project_id, delivery_id, available_at)
      SELECT project_id, id, next_attempt_at FROM postponed`;
  }

  /** Call it after the transaction, so a rollback is not counted. */
  count(attemptNumber: number, result: AttemptResult): void {
    const outcome = isSuccess(result)
      ? 'succeeded'
      : retryDelayMs(attemptNumber, result) === null
        ? 'dead'
        : 'retry';
    const reason =
      'errorCode' in result
        ? result.errorCode
        : `${Math.floor(result.responseStatus / 100)}xx`;
    this.metrics.attempts.inc({ outcome, reason });
  }

  /**
   * Takes the delivery, so that no other worker sends it. Returns null if there
   * is nothing to send: the job was a duplicate, or the endpoint was disabled or
   * deleted since. If a secret cannot be read, everything rolls back and the
   * delivery stays pending.
   */
  private claim({ projectId, deliveryId }: DeliveryJob): Promise<Claim | null> {
    return this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<ClaimedRow[]>`
        UPDATE event_deliveries AS d SET
          status = (CASE WHEN target.active THEN 'processing' ELSE 'canceled' END)::delivery_status,
          attempt_count = d.attempt_count + target.active::int,
          next_attempt_at = NULL,
          locked_until = CASE WHEN target.active THEN now() + make_interval(secs => ${LEASE_SECONDS}) END,
          finished_at = CASE WHEN NOT target.active THEN now() END
        FROM events AS e, event_deliveries AS before, (
          SELECT endpoints.project_id, endpoints.id, url,
            enabled AND endpoints.deleted_at IS NULL AND projects.deleted_at IS NULL AS active
          FROM endpoints JOIN projects ON projects.id = endpoints.project_id
        ) AS target
        WHERE d.project_id = ${projectId}::uuid AND d.id = ${deliveryId}::uuid
          AND d.status = 'pending' AND d.next_attempt_at <= now()
          AND before.project_id = d.project_id AND before.id = d.id
          AND e.project_id = d.project_id AND e.id = d.event_id
          AND target.project_id = d.project_id AND target.id = d.endpoint_id
        RETURNING d.status::text, d.attempt_count AS "attemptNumber",
          d.endpoint_id AS "endpointId", target.url, e.id AS "eventId",
          e.event_type AS "eventType", e.created_at AS "createdAt",
          (extract(epoch FROM now() - before.next_attempt_at) * 1000)::float8 AS "lateMs",
          e.payload::text AS data`;
      if (row?.status !== 'processing') return null;

      const sealed = await tx.endpointSecret.findMany({
        where: {
          projectId,
          endpointId: row.endpointId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: { id: 'desc' },
      });
      const secrets = sealed.map((secret) =>
        this.keyring.open(secret, row.endpointId),
      );
      if (secrets.length === 0) throw new Error('No signing secret');
      return { ...row, secrets };
    });
  }

  /**
   * Saves the attempt and what happens next: done, another attempt later, or
   * dead. The attempt number must still be the claimed one, so a worker that
   * stalled cannot overwrite a newer attempt. Returns false if it was too late.
   */
  async record(
    tx: Prisma.TransactionClient,
    { projectId, deliveryId }: DeliveryJob,
    attemptNumber: number,
    result: AttemptResult,
  ): Promise<boolean> {
    const delay = retryDelayMs(attemptNumber, result);
    const now = Date.now();
    const next =
      isSuccess(result) || delay === null
        ? {
            status: isSuccess(result)
              ? ('succeeded' as const)
              : ('dead' as const),
            finishedAt: new Date(now),
          }
        : { status: 'pending' as const, nextAttemptAt: new Date(now + delay) };

    const { count } = await tx.eventDelivery.updateMany({
      where: {
        projectId,
        id: deliveryId,
        status: 'processing',
        attemptCount: attemptNumber,
      },
      data: { ...next, lockedUntil: null },
    });
    if (count === 0) return false;

    const { startedAt, durationMs } = result;
    await tx.deliveryAttempt.create({
      data: {
        projectId,
        deliveryId,
        attemptNumber,
        startedAt,
        durationMs,
        ...('errorCode' in result
          ? { errorCode: result.errorCode }
          : {
              responseStatus: result.responseStatus,
              responseBody: result.responseBody,
            }),
      },
    });
    // The retry waits in PostgreSQL, not in Redis, so Redis cannot lose it.
    if (next.status === 'pending') {
      await tx.outboxEvent.create({
        data: { projectId, deliveryId, availableAt: next.nextAttemptAt },
      });
    }
    return true;
  }
}

/** Joined as text, because parsing the data would corrupt large numbers. */
function webhookBody({ eventId, eventType, createdAt, data }: Claim): string {
  const envelope = JSON.stringify({ id: eventId, eventType, createdAt });
  return `${envelope.slice(0, -1)},"data":${data}}`;
}
