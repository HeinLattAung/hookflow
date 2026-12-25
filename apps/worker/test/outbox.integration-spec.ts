import { randomUUID } from 'node:crypto';
import { DELIVERY_QUEUE } from '@hookflow/shared';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { inject } from 'vitest';
import { PrismaService } from '../src/database/prisma.service.js';
import { DeliveryQueue, type OutboxRow } from '../src/outbox/delivery-queue.js';
import { OutboxPublisher } from '../src/outbox/outbox-publisher.js';

// Database 15, so tests never touch the jobs of a running worker.
const redisUrl = new URL(inject('redisUrl'));
redisUrl.pathname = '/15';
const config = new ConfigService<never, true>({
  DATABASE_URL: inject('databaseUrl'),
  REDIS_URL: redisUrl.href,
});

describe('outbox publishing', () => {
  const prisma = new PrismaService(config);
  const deliveryQueue = new DeliveryQueue(config);
  const publisher = new OutboxPublisher(prisma, deliveryQueue);
  const redis = new Redis(redisUrl.href, { maxRetriesPerRequest: null });
  const queue = new Queue(DELIVERY_QUEUE, { connection: redis });

  let projectId: string;
  let endpointId: string;

  beforeAll(async () => {
    const organization = await prisma.organization.create({
      data: { name: 'Test', slug: randomUUID() },
    });
    ({ id: projectId } = await prisma.project.create({
      data: { organizationId: organization.id, name: 'Test', slug: 'test' },
    }));
    ({ id: endpointId } = await prisma.endpoint.create({
      data: { projectId, url: 'https://example.com', subscribedEvents: ['*'] },
    }));
    await vi.waitFor(() => expect(deliveryQueue.isReady).toBe(true));
  });

  beforeEach(async () => {
    await queue.obliterate({ force: true });
    await prisma.event.deleteMany();
  });

  afterAll(async () => {
    await queue.obliterate({ force: true });
    redis.disconnect();
    deliveryQueue.onApplicationShutdown();
    await prisma.onApplicationShutdown();
  });

  async function addToOutbox(count: number, availableAt = new Date()) {
    const events = Array.from({ length: count }, () => ({
      projectId,
      id: randomUUID(),
      eventType: 'test',
      payload: {},
    }));
    const deliveries = events.map(({ id }) => ({
      projectId,
      id: randomUUID(),
      eventId: id,
      endpointId,
    }));
    await prisma.event.createMany({ data: events });
    await prisma.eventDelivery.createMany({ data: deliveries });
    await prisma.outboxEvent.createMany({
      data: deliveries.map(({ id }) => ({
        projectId,
        deliveryId: id,
        availableAt,
      })),
    });
    return deliveries.map(({ id }) => id);
  }

  const unpublished = () =>
    prisma.outboxEvent.count({ where: { publishedAt: null } });
  const queuedDeliveries = async () =>
    (await queue.getJobs(['waiting'])).map(
      ({ data }) => (data as { deliveryId: string }).deliveryId,
    );

  it('publishes due rows, and leaves rows that are due later', async () => {
    const due = await addToOutbox(3);
    await addToOutbox(1, new Date(Date.now() + 60_000));
    expect(await publisher.publishBatch()).toBe(3);
    expect((await queuedDeliveries()).sort()).toEqual(due.sort());
    expect(await publisher.publishBatch()).toBe(0);
    expect(await unpublished()).toBe(1);
  });

  it('shares the rows between publishers without overlap', async () => {
    const all = await addToOutbox(250);
    const publish = vi.spyOn(deliveryQueue, 'publish');
    const sizes = await Promise.all([
      publisher.publishBatch(),
      publisher.publishBatch(),
      publisher.publishBatch(),
    ]);
    const published = publish.mock.calls.flatMap(([rows]) =>
      rows.map(({ deliveryId }) => deliveryId),
    );
    publish.mockRestore();
    expect(sizes.reduce((sum, size) => sum + size)).toBe(250);
    expect(published.sort()).toEqual(all.sort());
  });

  it('keeps the rows when the queue fails, and publishes them later', async () => {
    const [id] = await addToOutbox(1);
    vi.spyOn(deliveryQueue, 'publish').mockRejectedValueOnce(new Error('down'));
    await expect(publisher.publishBatch()).rejects.toThrow('down');
    expect(await unpublished()).toBe(1);
    expect(await publisher.publishBatch()).toBe(1);
    expect(await queuedDeliveries()).toEqual([id]);
  });

  it('queues one job when a crash makes it publish twice', async () => {
    const [id] = await addToOutbox(1);
    const publish = deliveryQueue.publish.bind(deliveryQueue);
    // The job reaches Redis, then the process dies before the commit.
    vi.spyOn(deliveryQueue, 'publish').mockImplementationOnce(
      async (rows: OutboxRow[]) => {
        await publish(rows);
        throw new Error('crash');
      },
    );
    await expect(publisher.publishBatch()).rejects.toThrow('crash');
    expect(await publisher.publishBatch()).toBe(1);
    expect(await queuedDeliveries()).toEqual([id]);
  });
});
