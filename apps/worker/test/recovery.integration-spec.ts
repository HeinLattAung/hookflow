import { randomBytes } from 'node:crypto';
import type { Prisma } from '@hookflow/database';
import { SecretKeyring } from '@hookflow/shared';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/database/prisma.service.js';
import { DeliveryService } from '../src/delivery/delivery.service.js';
import { MetricsService } from '../src/metrics/metrics.service.js';
import { RecoveryService } from '../src/recovery/recovery.service.js';
import { ReplayService } from '../src/replay/replay.service.js';
import { KeyRotationService } from '../src/recovery/key-rotation.service.js';
import { addSecret, config, createEndpoint, env } from './fixtures.js';

const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);

describe('recovery and replay', () => {
  const prisma = new PrismaService(config);
  const metrics = new MetricsService();
  const recovery = new RecoveryService(
    prisma,
    new DeliveryService(prisma, metrics, config),
    metrics,
  );
  const replays = new ReplayService(prisma);
  let projectId: string;
  let endpointId: string;
  let userId: string;

  beforeAll(async () => {
    ({ id: userId } = await prisma.user.create({
      data: { email: 'replay@example.com', name: 'Test', passwordHash: 'x' },
    }));
  });
  beforeEach(async () => {
    metrics.registry.resetMetrics();
    await prisma.event.deleteMany();
    await prisma.replayRequest.deleteMany();
    ({ projectId, endpointId } = await createEndpoint(
      prisma,
      'https://example.com',
    ));
  });
  afterAll(() => prisma.onApplicationShutdown());

  type Fields = Partial<Prisma.EventDeliveryUncheckedCreateInput>;
  async function createDelivery(fields: Fields = {}, eventType = 'test') {
    const event = await prisma.event.create({
      data: { projectId, eventType, payload: {} },
    });
    return prisma.eventDelivery.create({
      data: { projectId, eventId: event.id, endpointId, ...fields },
    });
  }
  const read = (id: string) =>
    prisma.eventDelivery.findUniqueOrThrow({
      where: { projectId_id: { projectId, id } },
      include: { attempts: true, outboxEvents: true },
    });

  describe('dead workers', () => {
    const processing = (attemptCount: number, lockedUntil: Date) =>
      createDelivery({
        status: 'processing',
        nextAttemptAt: null,
        attemptCount,
        lockedUntil,
      });

    it('retries a delivery whose lease has expired, and no other', async () => {
      const abandoned = await processing(1, ago(1));
      const active = await processing(1, ago(-30));
      expect(await recovery.recoverAbandoned()).toBe(1);
      expect(await recovery.recoverAbandoned()).toBe(0);
      const delivery = await read(abandoned.id);
      expect(delivery).toMatchObject({
        status: 'pending',
        attempts: [
          { attemptNumber: 1, errorCode: 'worker_lost', durationMs: null },
        ],
        outboxEvents: [{ availableAt: delivery.nextAttemptAt }],
      });
      expect((await read(active.id)).status).toBe('processing');
    });

    it('gives up if the fifth attempt was lost', async () => {
      const { id } = await processing(5, ago(1));
      await recovery.recoverAbandoned();
      expect(await read(id)).toMatchObject({
        status: 'dead',
        outboxEvents: [],
      });
    });

    it('recovers each delivery once when several workers look', async () => {
      const all = await Promise.all(
        Array.from({ length: 20 }, () => processing(1, ago(1))),
      );
      const counts = await Promise.all(
        Array.from({ length: 4 }, () => recovery.recoverAbandoned()),
      );
      expect(counts.reduce((sum, count) => sum + count)).toBe(20);
      expect((await metrics.recovered.get()).values).toContainEqual({
        labels: { lost: 'worker' },
        value: 20,
      });
      expect((await metrics.attempts.get()).values).toEqual([
        { labels: { outcome: 'retry', reason: 'worker_lost' }, value: 20 },
      ]);
      for (const { id } of all) {
        expect((await read(id)).attempts).toHaveLength(1);
      }
    });
  });

  it('re-encrypts every secret with a new encryption key', async () => {
    const next = {
      ...env,
      ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      ENCRYPTION_KEY_VERSION: 2,
    };
    const rotation = () =>
      new KeyRotationService(
        prisma,
        new ConfigService<never, true>({
          ...next,
          PREVIOUS_ENCRYPTION_KEY: env.ENCRYPTION_KEY,
        }),
      );
    await prisma.endpointSecret.deleteMany();
    const secrets = await Promise.all(
      Array.from({ length: 150 }, (_, i) =>
        addSecret(prisma, projectId, endpointId, new Date(Date.now() + i)),
      ),
    );
    // Two workers at once.
    const counts = await Promise.all([
      rotation().reencryptBatch(),
      rotation().reencryptBatch(),
    ]);
    counts.push(await rotation().reencryptBatch());
    expect(counts.reduce((sum, count) => sum + count)).toBe(150);
    expect(await rotation().reencryptBatch()).toBe(0);

    const withoutOldKey = new SecretKeyring(next);
    const rows = await prisma.endpointSecret.findMany();
    expect(
      rows.map((row) => withoutOldKey.open(row, endpointId)).sort(),
    ).toEqual(secrets.sort());
  });

  describe('lost jobs', () => {
    const outbox = (deliveryId: string, publishedAt: Date | null) =>
      prisma.outboxEvent.create({
        data: { projectId, deliveryId, publishedAt },
      });

    it('queues an overdue delivery again, once', async () => {
      const { id } = await createDelivery({ nextAttemptAt: ago(400) });
      await outbox(id, ago(400));
      expect(await recovery.requeueLost()).toBe(1);
      expect(await recovery.requeueLost()).toBe(0);
      expect((await metrics.recovered.get()).values).toContainEqual({
        labels: { lost: 'job' },
        value: 1,
      });
      expect((await read(id)).outboxEvents).toHaveLength(2);
    });

    it('leaves deliveries that are not lost', async () => {
      const waiting = await createDelivery({ nextAttemptAt: ago(400) });
      await outbox(waiting.id, null); // Redis is down, so nothing was published
      const recent = await createDelivery({ nextAttemptAt: ago(400) });
      await outbox(recent.id, ago(10));
      const later = await createDelivery({ nextAttemptAt: ago(-60) });
      await outbox(later.id, ago(400));
      const justDue = await createDelivery({ nextAttemptAt: ago(10) });
      await outbox(justDue.id, ago(400));
      expect(await recovery.requeueLost()).toBe(0);
    });
  });

  describe('bulk replay', () => {
    const dead = (eventType?: string) =>
      createDelivery(
        { status: 'dead', nextAttemptAt: null, finishedAt: ago(60) },
        eventType,
      );
    const request = (filter: Prisma.InputJsonObject = {}) =>
      prisma.replayRequest.create({
        data: { projectId, requestedByUser: userId, filter },
      });
    const replayed = (replayRequestId: string) =>
      prisma.eventDelivery.findMany({
        where: { projectId, replayRequestId },
        include: { outboxEvents: true },
      });

    it('creates new deliveries for dead ones only, and keeps the old', async () => {
      const failed = await dead();
      await createDelivery();
      await createDelivery({
        status: 'succeeded',
        nextAttemptAt: null,
        finishedAt: ago(60),
      });
      const { id } = await request();
      expect(await replays.runBatch()).toBe(true);
      expect(await replays.runBatch()).toBe(false);

      expect(await replayed(id)).toMatchObject([
        {
          eventId: failed.eventId,
          status: 'pending',
          attemptCount: 0,
          outboxEvents: [{ publishedAt: null }],
        },
      ]);
      expect((await read(failed.id)).status).toBe('dead');
      expect(
        await prisma.replayRequest.findFirstOrThrow({ where: { id } }),
      ).toMatchObject({ status: 'completed' });
    });

    it('does not replay the same failure again', async () => {
      await dead();
      const first = await request();
      await replays.runBatch();
      const second = await request();
      await replays.runBatch();
      expect(await replayed(second.id)).toHaveLength(0);

      // Unless the replay failed too: then only that one counts.
      await prisma.eventDelivery.updateMany({
        where: { replayRequestId: first.id },
        data: { status: 'dead', nextAttemptAt: null, finishedAt: new Date() },
      });
      const third = await request();
      await replays.runBatch();
      expect(await replayed(third.id)).toHaveLength(1);
    });

    it('applies the filter', async () => {
      const wanted = await dead('order.created');
      await dead('order.paid');
      const createdAfter = ago(60).toISOString();
      for (const [filter, count] of [
        [{ eventType: 'order.created', endpointId, createdAfter }, 1],
        [{ endpointId: wanted.id }, 0],
        [{ createdBefore: createdAfter }, 0],
        [{ createdAfter: ago(-60).toISOString() }, 0],
      ] as const) {
        const { id } = await request(filter);
        await replays.runBatch();
        expect(await replayed(id)).toHaveLength(count);
        await prisma.eventDelivery.deleteMany({
          where: { replayRequestId: id },
        });
      }
    });

    it('skips disabled endpoints', async () => {
      await dead();
      await prisma.endpoint.updateMany({
        where: { id: endpointId },
        data: { enabled: false },
      });
      const { id } = await request();
      await replays.runBatch();
      expect(await replayed(id)).toHaveLength(0);
    });

    it('never touches another project', async () => {
      const other = await createEndpoint(prisma, 'https://example.com');
      await dead();
      const { id } = await prisma.replayRequest.create({
        data: {
          projectId: other.projectId,
          requestedByUser: userId,
          filter: { endpointId },
        },
      });
      await replays.runBatch();
      expect(
        await prisma.eventDelivery.count({ where: { replayRequestId: id } }),
      ).toBe(0);
    });

    it('continues after a crash, without gaps or repeats', async () => {
      const events = await prisma.event.createManyAndReturn({
        data: Array.from({ length: 1200 }, () => ({
          projectId,
          eventType: 'test',
          payload: {},
        })),
        select: { id: true },
      });
      await prisma.eventDelivery.createMany({
        data: events.map(({ id: eventId }) => ({
          projectId,
          eventId,
          endpointId,
          status: 'dead' as const,
          nextAttemptAt: null,
          finishedAt: ago(60),
        })),
      });
      const { id } = await request();
      await replays.runBatch();
      // The second batch dies just before its transaction commits.
      const transaction = prisma.$transaction.bind(prisma);
      vi.spyOn(prisma, '$transaction').mockImplementationOnce(((
        work: (tx: Prisma.TransactionClient) => Promise<unknown>,
      ) =>
        transaction(async (tx) => {
          await work(tx);
          throw new Error('crash');
        })) as never);
      await expect(replays.runBatch()).rejects.toThrow('crash');
      expect(await replayed(id)).toHaveLength(500);

      while (await replays.runBatch());
      const deliveries = await replayed(id);
      expect(deliveries).toHaveLength(1200);
      expect(new Set(deliveries.map(({ eventId }) => eventId)).size).toBe(1200);
      expect(deliveries.every((d) => d.outboxEvents.length === 1)).toBe(true);
    });
  });
});
