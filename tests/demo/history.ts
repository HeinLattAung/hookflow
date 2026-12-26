import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '@hookflow/database';

const HOUR = 3_600_000;
/** From the first attempt to each one, with waits like the real ones. */
const STARTS = [0, 6_000, 43_000, 195_000];
const TYPES = ['order.created', 'order.paid', 'order.shipped', 'user.created'];

/** A UUIDv7 made at that moment. Analytics finds a period by the IDs. */
function idAt(time: number): string {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(time, 0, 6);
  bytes[6] = 0x70 | (bytes[6]! & 0x0f);
  bytes[8] = 0x80 | (bytes[8]! & 0x3f);
  return bytes
    .toString('hex')
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** A day of invented traffic, so that the charts are not empty. */
export async function addHistory(
  prisma: PrismaClient,
  projectId: string,
  endpointIds: string[],
): Promise<void> {
  const events = [];
  const deliveries = [];
  const attempts = [];
  const now = Date.now();
  for (let ago = 23.5 * HOUR; ago > HOUR / 6; ago -= HOUR / 60) {
    const hour = new Date(now - ago).getHours();
    const busy = 0.35 + 0.65 * Math.max(0, Math.sin(((hour - 7) / 15) * 3.14));
    if (Math.random() > busy) continue;
    const time = now - Math.round(ago);
    const eventId = idAt(time);
    events.push({
      projectId,
      id: eventId,
      eventType: TYPES[Math.floor(Math.random() ** 2 * TYPES.length)]!,
      payload: { orderId: `ord_${events.length + 1000}` },
      createdAt: new Date(time),
    });
    // One endpoint has a bad hour.
    const outage = ago > 5 * HOUR && ago < 6 * HOUR;
    for (const [index, endpointId] of endpointIds.entries()) {
      const dead = index === 0 && outage && Math.random() < 0.5;
      const isLate = !dead && Math.random() < 0.06;
      const count = isLate ? 2 + Math.floor(Math.random() ** 2 * 3) : 1;
      const id = idAt(time);
      deliveries.push({
        projectId,
        id,
        eventId,
        endpointId,
        status: dead ? ('dead' as const) : ('succeeded' as const),
        attemptCount: count,
        nextAttemptAt: null,
        createdAt: new Date(time),
        finishedAt: new Date(time + STARTS[count - 1]! + 200),
      });
      for (let number = 1; number <= count; number++) {
        attempts.push({
          projectId,
          deliveryId: id,
          attemptNumber: number,
          startedAt: new Date(time + STARTS[number - 1]!),
          durationMs: Math.round(40 + 90 * Math.random() ** 2),
          responseStatus: dead ? 404 : number === count ? 200 : 503,
        });
      }
    }
  }
  await prisma.event.createMany({ data: events });
  await prisma.eventDelivery.createMany({ data: deliveries });
  await prisma.deliveryAttempt.createMany({ data: attempts });
}
