import { Injectable } from '@nestjs/common';
import { BackgroundLoop } from '../common/background-loop.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  DeliveryService,
  LEASE_SECONDS,
} from '../delivery/delivery.service.js';

const INTERVAL_MS = 15_000;
const BATCH_SIZE = 100;
/** How overdue a delivery must be before its job counts as lost. */
const LOST_JOB_SECONDS = 300;

/** Finds deliveries that a dead worker or a lost Redis job left behind. */
@Injectable()
export class RecoveryService extends BackgroundLoop {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveries: DeliveryService,
  ) {
    super();
  }

  protected async runOnce(): Promise<number> {
    const abandoned = await this.recoverAbandoned();
    const lost = await this.requeueLost();
    if (abandoned)
      this.logger.warn(`${abandoned} deliveries lost their worker`);
    if (lost) this.logger.warn(`${lost} deliveries lost their job`);
    return Math.max(abandoned, lost) === BATCH_SIZE ? 0 : INTERVAL_MS;
  }

  /**
   * An expired lease means that the worker died or stalled. The receiver may or
   * may not have the webhook, so this counts as a failed attempt and is retried.
   */
  recoverAbandoned(): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          {
            projectId: string;
            deliveryId: string;
            attemptNumber: number;
            startedAt: Date;
          }[]
        >`
          SELECT project_id AS "projectId", id AS "deliveryId",
            attempt_count AS "attemptNumber",
            locked_until - make_interval(secs => ${LEASE_SECONDS}) AS "startedAt"
          FROM event_deliveries
          WHERE status = 'processing' AND locked_until < now()
          ORDER BY locked_until
          LIMIT ${BATCH_SIZE}
          FOR UPDATE SKIP LOCKED`;
        for (const { attemptNumber, startedAt, ...job } of rows) {
          await this.deliveries.record(tx, job, attemptNumber, {
            startedAt,
            errorCode: 'worker_lost',
          });
        }
        return rows.length;
      },
      { timeout: 15_000 },
    );
  }

  /**
   * Queues overdue deliveries again. Redis may have lost the job, or the queue is
   * only slow. That does no harm: the claim ignores a second job.
   */
  requeueLost(): Promise<number> {
    return this.prisma.$executeRaw`
      INSERT INTO outbox_events (project_id, delivery_id)
      SELECT project_id, id FROM event_deliveries AS d
      WHERE status = 'pending'
        AND next_attempt_at < now() - make_interval(secs => ${LOST_JOB_SECONDS})
        AND NOT EXISTS (
          SELECT 1 FROM outbox_events AS o
          WHERE o.project_id = d.project_id AND o.delivery_id = d.id
            AND (o.published_at IS NULL
              OR o.published_at > now() - make_interval(secs => ${LOST_JOB_SECONDS}))
        )
      ORDER BY next_attempt_at
      LIMIT ${BATCH_SIZE}
      FOR UPDATE OF d SKIP LOCKED`;
  }
}
