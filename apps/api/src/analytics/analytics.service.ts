import type { DeliveryStatus } from '@hookflow/database';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../database/prisma.service.js';

const HOUR = 60 * 60 * 1000;
const RANGES = {
  '24h': { bucketMs: HOUR, buckets: 24 },
  '7d': { bucketMs: 6 * HOUR, buckets: 28 },
  '30d': { bucketMs: 24 * HOUR, buckets: 30 },
};

export const analyticsSchema = z.object({
  range: z.enum(['24h', '7d', '30d']).default('24h'),
  /** Minutes ahead of UTC, so that days start at the reader's midnight. */
  utcOffset: z.coerce.number().int().min(-840).max(840).default(0),
});
export type AnalyticsInput = z.infer<typeof analyticsSchema>;

type Counts = Record<'succeeded' | 'unfinished' | 'dead' | 'canceled', number>;
const noCounts = (): Counts => ({
  succeeded: 0,
  unfinished: 0,
  dead: 0,
  canceled: 0,
});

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

    const [[events], groups, latencies] = await Promise.all([
      this.prisma.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM events
        WHERE project_id = ${projectId}::uuid AND id >= ${firstId}::uuid`,
      this.prisma.$queryRaw<
        {
          bucket: number;
          endpointId: string;
          status: DeliveryStatus;
          count: number;
        }[]
      >`
        SELECT floor(extract(epoch FROM created_at - ${since}::timestamptz) * 1000 / ${bucketMs}::int)::int AS bucket,
          endpoint_id AS "endpointId", status::text, count(*)::int AS count
        FROM event_deliveries
        WHERE project_id = ${projectId}::uuid AND id >= ${firstId}::uuid
        GROUP BY 1, 2, 3
        ORDER BY 2, 1`,
      // One row per endpoint, and one with a null endpoint for all together.
      this.prisma.$queryRaw<
        { endpointId: string | null; p50: number; p95: number }[]
      >`
        SELECT d.endpoint_id AS "endpointId",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY a.duration_ms) AS p50,
          percentile_cont(0.95) WITHIN GROUP (ORDER BY a.duration_ms) AS p95
        FROM delivery_attempts AS a
        JOIN event_deliveries AS d ON d.project_id = a.project_id AND d.id = a.delivery_id
        WHERE a.project_id = ${projectId}::uuid AND a.delivery_id >= ${firstId}::uuid
          AND d.project_id = ${projectId}::uuid AND d.id >= ${firstId}::uuid
          AND a.response_status IS NOT NULL
        GROUP BY GROUPING SETS ((d.endpoint_id), ())`,
    ]);

    const total = noCounts();
    const buckets = Array.from({ length: count }, (_, index) => ({
      start: new Date(since.getTime() + index * bucketMs),
      ...noCounts(),
    }));
    const endpoints = new Map<string, Counts>();
    for (const { bucket, endpointId, status, count } of groups) {
      const key =
        status === 'pending' || status === 'processing' ? 'unfinished' : status;
      const endpoint = endpoints.get(endpointId) ?? noCounts();
      endpoints.set(endpointId, endpoint);
      endpoint[key] += count;
      total[key] += count;
      const target = buckets[bucket];
      if (target) target[key] += count;
    }

    const responseMs = (id: string | null) => {
      const row = latencies.find(({ endpointId }) => endpointId === id);
      return row && row.p50 !== null
        ? { p50: Math.round(row.p50), p95: Math.round(row.p95) }
        : null;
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
      endpoints: [...endpoints].map(([endpointId, counts]) => ({
        endpointId,
        deliveries: counts,
        successRate: successRate(counts),
        responseMs: responseMs(endpointId),
      })),
    };
  }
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
