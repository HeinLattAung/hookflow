import type { WorkerEnv } from '@hookflow/config';
import {
  type DeliveryJob,
  openSecret,
  signWebhook,
  WEBHOOK_HEADERS,
} from '@hookflow/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service.js';
import { type AttemptResult, sendWebhook } from './send-webhook.js';

const TIMEOUT_MS = 10_000;
/** Must outlast the request and saving its result. */
const LEASE_SECONDS = 60;

interface ClaimedRow {
  status: 'processing' | 'canceled';
  attemptNumber: number;
  endpointId: string;
  url: string;
  eventId: string;
  eventType: string;
  createdAt: Date;
  /** The exact JSON text the customer sent. */
  data: string;
}

type Claim = ClaimedRow & { secrets: string[] };

@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<WorkerEnv, true>,
  ) {
    this.encryptionKey = Buffer.from(
      config.get('ENCRYPTION_KEY', { infer: true }),
      'base64',
    );
  }

  /**
   * Makes one attempt. A crash after sending but before saving leaves the
   * delivery "processing", so the receiver may get the event a second time.
   */
  async deliver(job: DeliveryJob, timeoutMs = TIMEOUT_MS): Promise<void> {
    const claim = await this.claim(job);
    if (!claim) return;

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
      timeoutMs,
    );
    await this.record(job, claim.attemptNumber, result);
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
        FROM events AS e, (
          SELECT endpoints.project_id, endpoints.id, url,
            enabled AND endpoints.deleted_at IS NULL AND projects.deleted_at IS NULL AS active
          FROM endpoints JOIN projects ON projects.id = endpoints.project_id
        ) AS target
        WHERE d.project_id = ${projectId}::uuid AND d.id = ${deliveryId}::uuid
          AND d.status = 'pending' AND d.next_attempt_at <= now()
          AND e.project_id = d.project_id AND e.id = d.event_id
          AND target.project_id = d.project_id AND target.id = d.endpoint_id
        RETURNING d.status::text, d.attempt_count AS "attemptNumber",
          d.endpoint_id AS "endpointId", target.url, e.id AS "eventId",
          e.event_type AS "eventType", e.created_at AS "createdAt",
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
        openSecret(secret, this.encryptionKey, row.endpointId),
      );
      if (secrets.length === 0) throw new Error('No signing secret');
      return { ...row, secrets };
    });
  }

  /**
   * Saves the attempt and its result together. The attempt number must still be
   * the claimed one, so a worker that stalled cannot overwrite a newer attempt.
   */
  private async record(
    { projectId, deliveryId }: DeliveryJob,
    attemptNumber: number,
    result: AttemptResult,
  ): Promise<void> {
    const succeeded =
      'responseStatus' in result &&
      result.responseStatus >= 200 &&
      result.responseStatus < 300;

    const saved = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.eventDelivery.updateMany({
        where: {
          projectId,
          id: deliveryId,
          status: 'processing',
          attemptCount: attemptNumber,
        },
        data: {
          // Every failure is final until step 6 adds retries.
          status: succeeded ? 'succeeded' : 'dead',
          lockedUntil: null,
          finishedAt: new Date(),
        },
      });
      if (count === 0) return false;
      await tx.deliveryAttempt.create({
        data: { projectId, deliveryId, attemptNumber, ...result },
      });
      return true;
    });
    if (!saved) {
      this.logger.warn(
        `Delivery ${deliveryId}: attempt ${attemptNumber} finished too late, its result was dropped`,
      );
    }
  }
}

/** Joined as text, because parsing the data would corrupt large numbers. */
function webhookBody({ eventId, eventType, createdAt, data }: Claim): string {
  const envelope = JSON.stringify({ id: eventId, eventType, createdAt });
  return `${envelope.slice(0, -1)},"data":${data}}`;
}
