import { randomUUID } from 'node:crypto';
import { DELIVERY_QUEUE } from '@hookflow/shared';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { PrismaService } from '../src/database/prisma.service.js';
import { MetricsService } from '../src/metrics/metrics.service.js';
import { SystemMetrics } from '../src/metrics/system-metrics.js';
import { DeliveryQueue } from '../src/outbox/delivery-queue.js';
import { config, createEndpoint, env, redisUrl } from './fixtures.js';

describe('system metrics', () => {
  const started: (() => Promise<void>)[] = [];
  afterEach(async () => {
    for (const stop of started.splice(0)) await stop();
    vi.restoreAllMocks();
  });

  function start(settings = config) {
    const prisma = new PrismaService(settings);
    const queue = new DeliveryQueue(settings);
    const { registry } = new MetricsService();
    new SystemMetrics({ registry } as MetricsService, prisma, queue);
    started.push(async () => {
      queue.onApplicationShutdown();
      await prisma.onApplicationShutdown();
    });
    const read = async () =>
      (await registry.metrics())
        .split('\n')
        .filter((line) => /^hookflow_(postgres|redis|outbox|queue)/.test(line));
    return { prisma, queue, read };
  }

  it('shows what waits in the outbox and in the queue', async () => {
    const { prisma, queue, read } = start();
    const redis = new Redis(redisUrl.href, { maxRetriesPerRequest: null });
    const raw = new Queue(DELIVERY_QUEUE, { connection: redis });
    try {
      await vi.waitFor(() => expect(queue.isReady).toBe(true));
      await raw.obliterate({ force: true });
      await prisma.outboxEvent.deleteMany();
      expect(await read()).toEqual([
        'hookflow_postgres_up 1',
        'hookflow_outbox_due_rows 0',
        'hookflow_outbox_oldest_due_seconds 0',
        'hookflow_redis_up 1',
        'hookflow_queue_jobs{state="waiting"} 0',
        'hookflow_queue_jobs{state="active"} 0',
        'hookflow_queue_jobs{state="delayed"} 0',
      ]);

      const { projectId, endpointId } = await createEndpoint(
        prisma,
        'https://example.com',
      );
      const event = await prisma.event.create({
        data: { projectId, eventType: 'test', payload: {} },
      });
      const { id: deliveryId } = await prisma.eventDelivery.create({
        data: { projectId, eventId: event.id, endpointId },
      });
      const row = (seconds: number, publishedAt?: Date) => ({
        projectId,
        deliveryId,
        availableAt: new Date(Date.now() + seconds * 1000),
        publishedAt,
      });
      await prisma.outboxEvent.createMany({
        data: [row(-100), row(-20), row(60), row(-500, new Date())],
      });
      await queue.publish([
        { id: 1n, projectId, deliveryId: randomUUID(), endpointId },
      ]);

      const lines = await read();
      expect(lines).toContain('hookflow_outbox_due_rows 2');
      expect(lines).toContain('hookflow_queue_jobs{state="waiting"} 1');
      const [, age] = lines
        .find((line) => line.startsWith('hookflow_outbox_oldest'))!
        .split(' ');
      expect(Number(age)).toBeGreaterThan(95);
      expect(Number(age)).toBeLessThan(110);
    } finally {
      await raw.obliterate({ force: true });
      redis.disconnect();
    }
  });

  it('reports an outage instead of failing or repeating old numbers', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { read } = start(
      new ConfigService<never, true>({
        ...env,
        DATABASE_URL: 'postgresql://x:x@127.0.0.1:1/x',
        REDIS_URL: 'redis://127.0.0.1:1',
      }),
    );
    const begin = performance.now();
    expect(await read()).toEqual([
      'hookflow_postgres_up 0',
      'hookflow_redis_up 0',
    ]);
    // Without waiting for the time limit below.
    expect(performance.now() - begin).toBeLessThan(2000);
  });

  it('drops the numbers of a queue that it can no longer read', async () => {
    const { queue, read } = start();
    await vi.waitFor(() => expect(queue.isReady).toBe(true));
    expect((await read()).join()).toContain('hookflow_queue_jobs');
    vi.spyOn(queue, 'counts').mockRejectedValue(new Error('gone'));
    const lines = (await read()).join();
    expect(lines).toContain('hookflow_redis_up 0');
    expect(lines).not.toContain('hookflow_queue_jobs');
  });

  it('does not wait long for a database that hangs', async () => {
    const { prisma, read } = start();
    vi.spyOn(prisma, '$queryRaw').mockReturnValue(
      new Promise(() => undefined) as never,
    );
    const begin = performance.now();
    expect(await read()).toContain('hookflow_postgres_up 0');
    expect(performance.now() - begin).toBeLessThan(4000);
  });
});
