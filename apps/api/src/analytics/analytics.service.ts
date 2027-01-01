import type { DeliveryStatus } from '@hookflow/database';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../database/prisma.service.js';

const HOUR = 60 * 60 * 1000;
const RANGES = {
  '1h': { bucketMs: HOUR / 60, buckets: 60 },
  '24h': { bucketMs: HOUR, buckets: 24 },
  '7d': { bucketMs: 6 * HOUR, buckets: 28 },
  '30d': { bucketMs: 24 * HOUR, buckets: 30 },
};

export const analyticsSchema = z.object({
  range: z.enum(['1h', '24h', '7d', '30d']).default('24h'),
  /** Minutes ahead of UTC, so that days start at the reader's midnight. */
  utcOffset: z.coerce.number().int().min(-840).max(840).default(0),
});
export type AnalyticsInput = z.infer<typeof analyticsSchema>;

/** With more, a lane of the timetable shows totals. */
const MAX_ROUTES = 60;
/** Counting further would not change what a person does. */
const MAX_OPEN_FAILURES = 1000;

interface Counts {
  succeeded: number;
  /** Those of `succeeded` that needed more than one attempt. */
  late: number;
  unfinished: number;
  dead: number;
  canceled: number;
}
const noCounts = (): Counts => ({
  succeeded: 0,
  late: 0,
  unfinished: 0,
  dead: 0,
  canceled: 0,
});

interface EndpointCounts {
  counts: Counts;
  buckets: Map<number, Counts>;
}

interface RouteRow {
  id: string;
  endpointId: string;
  eventType: string;
  status: DeliveryStatus;
  attemptCount: number;
  nextAttemptAt: Date | null;
  createdAt: Date;
  attemptTimes: Date[];
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Deliveries count in the period in which they were created, by the status
   * they have now. IDs start with their creation time, so the primary key finds
   * a period without another index.
   */
  async get(projectId: string, { range, utcOffset }: AnalyticsInput) {
    const { bucketMs, buckets: count } = RANGES[range];
    const offsetMs = utcOffset * 60 * 1000;
    const until =
      Math.ceil((Date.now() + offsetMs) / bucketMs) * bucketMs - offsetMs;
    const since = new Date(until - count * bucketMs);
    const firstId = lowestIdAt(since);

    const [[events], groups, latencies, openFailures, routes] =
      await Promise.all([
        this.prisma.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM events
        WHERE project_id = ${projectId}::uuid AND id >= ${firstId}::uuid`,
        this.prisma.$queryRaw<
          {
            start: Date;
            endpointId: string;
            status: DeliveryStatus;
            again: boolean;
            count: number;
          }[]
        >`
        SELECT date_bin(make_interval(secs => ${bucketMs / 1000}::int), created_at, ${since}::timestamptz) AS start,
          endpoint_id AS "endpointId", status,
          attempt_count > 1 AS again, count(*)::int AS count
        FROM event_deliveries
        WHERE project_id = ${projectId}::uuid AND id >= ${firstId}::uuid
        GROUP BY 1, 2, 3, 4
        ORDER BY 2, 1`,
        // One row per endpoint, and one with a null endpoint for all together.
        // Counts each duration first: percentile_cont would sort every attempt,
        // which takes three times as long for a million.
        this.prisma.$queryRaw<
          { endpointId: string | null; p50: number; p95: number }[]
        >`
        WITH counts AS (
          SELECT d.endpoint_id, a.duration_ms AS ms, count(*) AS count
          FROM delivery_attempts AS a
          JOIN event_deliveries AS d ON d.project_id = a.project_id AND d.id = a.delivery_id
          WHERE a.project_id = ${projectId}::uuid AND a.delivery_id >= ${firstId}::uuid
            AND d.project_id = ${projectId}::uuid AND d.id >= ${firstId}::uuid
            AND a.response_status IS NOT NULL AND a.duration_ms IS NOT NULL
          GROUP BY 1, 2
        ), places AS (
          SELECT endpoint_id, ms,
            sum(sum(count)) OVER (PARTITION BY endpoint_id ORDER BY ms) AS place,
            sum(sum(count)) OVER (PARTITION BY endpoint_id) AS total
          FROM counts
          GROUP BY GROUPING SETS ((endpoint_id, ms), (ms))
        )
        SELECT endpoint_id AS "endpointId",
          min(ms) FILTER (WHERE place >= total * 0.5) AS p50,
          min(ms) FILTER (WHERE place >= total * 0.95) AS p95
        FROM places GROUP BY 1`,
        this.openFailures(projectId),
        range === '1h' ? this.routes(projectId, firstId) : [],
      ]);

    const total = noCounts();
    const buckets = Array.from({ length: count }, (_, index) => ({
      start: new Date(since.getTime() + index * bucketMs),
      ...noCounts(),
    }));
    const endpoints = new Map<string, EndpointCounts>();
    for (const { start, endpointId, status, again, count } of groups) {
      const bucket = (start.getTime() - since.getTime()) / bucketMs;
      const key =
        status === 'pending' || status === 'processing' ? 'unfinished' : status;
      const endpoint = endpoints.get(endpointId) ?? {
        counts: noCounts(),
        buckets: new Map<number, Counts>(),
      };
      endpoints.set(endpointId, endpoint);
      const inBucket = endpoint.buckets.get(bucket) ?? noCounts();
      endpoint.buckets.set(bucket, inBucket);
      for (const target of [
        total,
        endpoint.counts,
        inBucket,
        buckets[bucket],
      ]) {
        if (!target) continue;
        target[key] += count;
        if (status === 'succeeded' && again) target.late += count;
      }
    }

    const responseMs = (id: string | null) => {
      const row = latencies.find(({ endpointId }) => endpointId === id);
      return row ? { p50: row.p50, p95: row.p95 } : null;
    };
    return {
      since,
      until: new Date(until),
      bucketSeconds: bucketMs / 1000,
      events: events?.count ?? 0,
      deliveries: total,
      successRate: successRate(total),
      responseMs: responseMs(null),
      buckets,
      openFailures,
      endpoints: [...endpoints].map(([endpointId, { counts, buckets }]) => ({
        endpointId,
        deliveries: counts,
        successRate: successRate(counts),
        responseMs: responseMs(endpointId),
        /** Only those with deliveries. `index` is the place in `buckets`. */
        buckets: [...buckets].map(([index, counts]) => ({ index, ...counts })),
        /**
         * Every delivery that did not arrive at the first attempt, for the last
         * hour. Null for longer periods, or if there are too many.
         */
        routes: range === '1h' ? drawable(routes, endpointId) : null,
      })),
    };
  }

  /**
   * Failures that nobody has sent again, whenever they happened. Endpoints that
   * are disabled or deleted are left out, like in a bulk replay.
   */
  private openFailures(projectId: string) {
    return this.prisma.$queryRaw<{ endpointId: string; count: number }[]>`
      SELECT endpoint_id AS "endpointId", count(*)::int AS count
      FROM (
        SELECT d.endpoint_id FROM event_deliveries AS d
        JOIN endpoints AS e ON e.project_id = d.project_id AND e.id = d.endpoint_id
        WHERE d.project_id = ${projectId}::uuid AND d.status = 'dead'
          AND e.enabled AND e.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM event_deliveries AS newer
            WHERE newer.project_id = d.project_id AND newer.event_id = d.event_id
              AND newer.endpoint_id = d.endpoint_id AND newer.id > d.id)
        LIMIT ${MAX_OPEN_FAILURES}
      ) AS failures
      GROUP BY 1 ORDER BY 2 DESC, 1`;
  }

  private routes(projectId: string, firstId: string) {
    return this.prisma.$queryRaw<RouteRow[]>`
      SELECT d.id, d.endpoint_id AS "endpointId", e.event_type AS "eventType",
        d.status::text, d.attempt_count AS "attemptCount",
        d.next_attempt_at AS "nextAttemptAt", d.created_at AS "createdAt",
        ARRAY(
          SELECT a.started_at FROM delivery_attempts AS a
          WHERE a.project_id = d.project_id AND a.delivery_id = d.id
          ORDER BY a.attempt_number) AS "attemptTimes"
      FROM (
        SELECT *, row_number() OVER (PARTITION BY endpoint_id ORDER BY id) AS place
        FROM event_deliveries
        WHERE project_id = ${projectId}::uuid AND id >= ${firstId}::uuid
          AND attempt_count > 0
          AND NOT (attempt_count = 1 AND status IN ('succeeded', 'processing'))
      ) AS d
      JOIN events AS e ON e.project_id = d.project_id AND e.id = d.event_id
      WHERE d.place <= ${MAX_ROUTES + 1}
      ORDER BY d.id`;
  }
}

function drawable(routes: RouteRow[], id: string) {
  const own = routes.filter(({ endpointId }) => endpointId === id);
  return own.length > MAX_ROUTES ? null : own;
}

/** Of the deliveries that have ended. Null if there are none. */
function successRate({ succeeded, dead }: Counts): number | null {
  return succeeded + dead === 0 ? null : succeeded / (succeeded + dead);
}

/** The smallest UUIDv7 of this moment: 48 bits of milliseconds, then zeros. */
export function lowestIdAt(time: Date): string {
  const hex = time.getTime().toString(16).padStart(12, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8)}-0000-0000-000000000000`;
}
