import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import dns from 'node:dns';
import { once } from 'node:events';
import {
  createServer,
  type IncomingHttpHeaders,
  type RequestListener,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { DELIVERY_QUEUE } from '@hookflow/shared';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { PrismaService } from '../src/database/prisma.service.js';
import { MetricsService } from '../src/metrics/metrics.service.js';
import { DeliveryService } from '../src/delivery/delivery.service.js';
import { DeliveryWorker } from '../src/delivery/delivery-worker.js';
import { DeliveryQueue } from '../src/outbox/delivery-queue.js';
import { OutboxPublisher } from '../src/outbox/outbox-publisher.js';
import {
  addSecret,
  aMomentAgo,
  config,
  createEndpoint,
  env,
  redisUrl,
} from './fixtures.js';

describe('delivery', () => {
  const prisma = new PrismaService(config);
  const metrics = new MetricsService();
  const service = new DeliveryService(prisma, metrics, config);

  // A receiver on this computer. Each test decides how it answers.
  let answer: RequestListener;
  let received: { path?: string; headers: IncomingHttpHeaders; body: string }[];
  const receiver = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      received.push({
        path: request.url,
        headers: request.headers,
        body: Buffer.concat(chunks).toString(),
      });
      answer(request, response);
    });
  });
  let receiverUrl: string;

  beforeAll(async () => {
    receiver.listen(0, '127.0.0.1');
    await once(receiver, 'listening');
    const { port } = receiver.address() as AddressInfo;
    receiverUrl = `http://127.0.0.1:${port}`;
  });

  beforeEach(() => {
    received = [];
    answer = (_, response) => response.end('ok');
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    receiver.closeAllConnections();
    receiver.close();
    await prisma.onApplicationShutdown();
  });

  async function createDelivery({
    url = `${receiverUrl}/hook`,
    data = '{}',
    nextAttemptAt = aMomentAgo(),
  } = {}) {
    const { projectId, endpointId, secret } = await createEndpoint(prisma, url);
    const eventId = randomUUID();
    await prisma.$executeRaw`
      INSERT INTO events (project_id, id, event_type, payload)
      VALUES (${projectId}::uuid, ${eventId}::uuid, 'order.created', ${data}::json)`;
    const { id: deliveryId } = await prisma.eventDelivery.create({
      data: { projectId, eventId, endpointId, nextAttemptAt },
    });
    const job = { projectId, deliveryId };
    return { job, projectId, endpointId, eventId, secret };
  }

  const read = ({ projectId, deliveryId }: Delivery['job']) =>
    prisma.eventDelivery.findUniqueOrThrow({
      where: { projectId_id: { projectId, id: deliveryId } },
      include: { attempts: true, outboxEvents: true },
    });
  type Delivery = Awaited<ReturnType<typeof createDelivery>>;

  // Written out here on purpose, the way a receiver would do it.
  const signature = (secret: string, timestamp: string, body: string) =>
    `v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;

  it('sends the exact data, signed, and saves the attempt', async () => {
    const data = '{"b":1.10,  "a":12345678901234567890, "é":"\\u00e9"}';
    const { job, eventId, secret } = await createDelivery({ data });
    await service.deliver(job);

    expect(received).toHaveLength(1);
    const { path, headers, body } = received[0]!;
    expect(path).toBe('/hook');
    expect(body).toContain(`"data":${data}}`);
    expect(JSON.parse(body)).toMatchObject({
      id: eventId,
      eventType: 'order.created',
      createdAt: expect.stringMatching(/^\d{4}-.*Z$/) as string,
    });
    expect(headers).toMatchObject({
      'content-type': 'application/json',
      'x-hookflow-event-id': eventId,
      'x-hookflow-event-type': 'order.created',
    });
    const timestamp = headers['x-hookflow-timestamp'] as string;
    expect(Math.abs(Date.now() / 1000 - Number(timestamp))).toBeLessThan(5);
    expect(headers['x-hookflow-signature']).toBe(
      signature(secret, timestamp, body),
    );

    const delivery = await read(job);
    expect(delivery).toMatchObject({ status: 'succeeded', attemptCount: 1 });
    expect(delivery.attempts).toMatchObject([
      {
        attemptNumber: 1,
        responseStatus: 200,
        responseBody: 'ok',
        errorCode: null,
      },
    ]);
  });

  it('signs with the old secret too until it expires', async () => {
    const { job, projectId, endpointId, secret } = await createDelivery();
    const old = await addSecret(
      prisma,
      projectId,
      endpointId,
      new Date(Date.now() + 60_000),
    );
    const expired = await addSecret(prisma, projectId, endpointId, new Date());
    await service.deliver(job);

    const { headers, body } = received[0]!;
    const timestamp = headers['x-hookflow-timestamp'] as string;
    const sent = (headers['x-hookflow-signature'] as string).split(',');
    expect(sent.sort()).toEqual(
      [secret, old].map((key) => signature(key, timestamp, body)).sort(),
    );
    expect(sent).not.toContain(signature(expired, timestamp, body));
  });

  it.each([302, 404])('does not retry after %i', async (status) => {
    answer = (_, response) =>
      response.writeHead(status, { Location: '/elsewhere' }).end('no');
    const { job } = await createDelivery();
    await service.deliver(job);
    expect(received).toHaveLength(1); // the redirect was not followed
    expect(await read(job)).toMatchObject({
      status: 'dead',
      attempts: [{ responseStatus: status, responseBody: 'no' }],
    });
  });

  it('retries on schedule, five times at most, then gives up', async () => {
    answer = (_, response) => response.writeHead(500).end();
    const { job } = await createDelivery();
    for (const [index, seconds] of [5, 30, 120, 600].entries()) {
      const before = Date.now();
      await service.deliver(job);
      const { status, nextAttemptAt, outboxEvents, finishedAt } =
        await read(job);
      expect(status).toBe('pending');
      expect(finishedAt).toBeNull();
      const wait = (nextAttemptAt!.getTime() - before) / 1000;
      expect(wait).toBeGreaterThanOrEqual(seconds);
      expect(wait).toBeLessThan(seconds * 1.5 + 2);
      // The job is published at the moment the delivery is due, not before.
      expect(outboxEvents).toHaveLength(index + 1);
      expect(outboxEvents.at(-1)).toMatchObject({
        availableAt: nextAttemptAt,
        publishedAt: null,
      });

      await service.deliver(job); // too early, so nothing happens
      expect(received).toHaveLength(index + 1);
      await prisma.eventDelivery.updateMany({
        where: { id: job.deliveryId },
        data: { nextAttemptAt: aMomentAgo() },
      });
    }
    await service.deliver(job);
    const delivery = await read(job);
    expect(delivery).toMatchObject({ status: 'dead', attemptCount: 5 });
    expect(delivery.attempts).toHaveLength(5);
    expect(delivery.outboxEvents).toHaveLength(4);
    // Every attempt sends the same event, so receivers can ignore repeats.
    expect(new Set(received.map(({ body }) => body)).size).toBe(1);
  });

  it('waits as long as the receiver asks', async () => {
    answer = (_, response) =>
      response.writeHead(429, { 'Retry-After': '900' }).end();
    const { job } = await createDelivery();
    await service.deliver(job);
    const { nextAttemptAt } = await read(job);
    const wait = (nextAttemptAt!.getTime() - Date.now()) / 1000;
    expect(wait).toBeGreaterThan(890);
    expect(wait).toBeLessThan(905);
  });

  it('gives up on a receiver that does not answer', async () => {
    answer = () => undefined;
    const { job } = await createDelivery();
    await service.deliver(job, 200);
    const delivery = await read(job);
    expect(delivery).toMatchObject({
      status: 'pending',
      attempts: [{ responseStatus: null, errorCode: 'timeout' }],
    });
    expect(delivery.attempts[0]?.durationMs).toBeLessThan(1000);
  });

  it('accepts a success status even if the body never ends', async () => {
    answer = (_, response) => response.write('partial');
    const { job } = await createDelivery();
    await service.deliver(job, 200);
    expect(await read(job)).toMatchObject({
      status: 'succeeded',
      attempts: [{ responseStatus: 200, responseBody: 'partial' }],
    });
  });

  it.each([
    ['a closed port', () => 'http://127.0.0.1:1', 'connection'],
    ['broken TLS', () => receiverUrl.replace('http:', 'https:'), 'connection'],
    ['an unknown host', () => 'http://hookflow.invalid', 'dns'],
  ])('records %s', async (_, url, errorCode) => {
    const { job } = await createDelivery({ url: url() });
    await service.deliver(job);
    expect(await read(job)).toMatchObject({
      status: 'pending',
      attempts: [{ responseStatus: null, errorCode }],
    });
  });

  describe('private addresses', () => {
    const strict = new DeliveryService(
      prisma,
      metrics,
      new ConfigService<never, true>({
        ...env,
        ALLOW_PRIVATE_ENDPOINTS: false,
      }),
    );
    const port = () => new URL(receiverUrl).port;
    const expectBlocked = async (job: Delivery['job']) => {
      expect(received).toHaveLength(0);
      expect(await read(job)).toMatchObject({
        status: 'dead', // not retried
        attempts: [{ responseStatus: null, errorCode: 'blocked_ip' }],
      });
    };

    it.each(['127.0.0.1', 'localhost', '[::ffff:127.0.0.1]', '2130706433'])(
      'never connects to %s',
      async (host) => {
        const { job } = await createDelivery({
          url: `http://${host}:${port()}`,
        });
        await strict.deliver(job);
        await expectBlocked(job);
      },
    );

    // A public name whose DNS answer the attacker controls.
    const answerDns = (...answers: string[][]) =>
      vi.spyOn(dns, 'lookup').mockImplementation(((
        _: string,
        __: object,
        callback: (error: null, addresses: object[]) => void,
      ) => {
        const next = answers.length > 1 ? answers.shift() : answers[0];
        callback(
          null,
          (next ?? []).map((address) => ({ address, family: 4 })),
        );
      }) as never);

    it.each([[['127.0.0.1']], [['1.1.1.1', '127.0.0.1']]])(
      'blocks a public name that resolves to %j',
      async (answer) => {
        answerDns(answer);
        const url = `http://hooks.example.com:${port()}`;
        const { job } = await createDelivery({ url });
        await strict.deliver(job);
        await expectBlocked(job);
      },
    );

    it('asks DNS once, so the answer cannot change after the check', async () => {
      // A public address where this port is closed, then our receiver.
      const lookup = answerDns(['1.1.1.1'], ['127.0.0.1']);
      const { job } = await createDelivery({
        url: `http://hooks.example.com:${port()}`,
      });
      await strict.deliver(job, 300);
      expect(lookup).toHaveBeenCalledOnce();
      expect(received).toHaveLength(0);
      // It did try the public address.
      const { attempts } = await read(job);
      expect(attempts[0]?.errorCode).toMatch(/timeout|connection/);
    });
  });

  it('keeps only the start of a large response, and no NUL characters', async () => {
    // é takes two bytes, so the limit cuts one in half.
    answer = (_, response) => response.end(`a\0${'é'.repeat(500_000)}`);
    const { job } = await createDelivery();
    await service.deliver(job);
    const { status, attempts } = await read(job);
    expect(status).toBe('succeeded');
    expect(attempts[0]?.responseBody).toBe(`a${'é'.repeat(2047)}`);

    answer = (_, response) => response.end(`a${'é'.repeat(500_000)}`);
    const other = await createDelivery();
    await service.deliver(other.job);
    expect((await read(other.job)).attempts[0]?.responseBody).toBe(
      `a${'é'.repeat(2047)}`,
    );
  });

  it('sends once when the same job arrives many times at once', async () => {
    const { job } = await createDelivery();
    await Promise.all(Array.from({ length: 10 }, () => service.deliver(job)));
    await service.deliver(job);
    expect(received).toHaveLength(1);
    expect((await read(job)).attempts).toHaveLength(1);
  });

  it('does not send before the delivery is due', async () => {
    const nextAttemptAt = new Date(Date.now() + 60_000);
    const { job } = await createDelivery({ nextAttemptAt });
    await service.deliver(job);
    expect(received).toHaveLength(0);
    expect((await read(job)).status).toBe('pending');
  });

  it.each(['disabled endpoint', 'deleted endpoint', 'deleted project'])(
    'cancels instead of sending to a %s',
    async (reason) => {
      const { job, projectId, endpointId } = await createDelivery();
      const endpoint = { projectId_id: { projectId, id: endpointId } };
      const deletedAt = new Date();
      if (reason === 'deleted project') {
        await prisma.project.update({
          where: { id: projectId },
          data: { deletedAt },
        });
      } else {
        await prisma.endpoint.update({
          where: endpoint,
          data:
            reason === 'disabled endpoint' ? { enabled: false } : { deletedAt },
        });
      }
      await service.deliver(job);
      expect(received).toHaveLength(0);
      expect(await read(job)).toMatchObject({
        status: 'canceled',
        attemptCount: 0,
        attempts: [],
      });
    },
  );

  it('drops the result of a worker that stalled past its lease', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const { job, projectId } = await createDelivery();
    let respond = () => {};
    answer = (_, response) => (respond = () => void response.end());
    const delivering = service.deliver(job);
    await vi.waitFor(() => expect(received).toHaveLength(1));
    // Meanwhile another worker has started the second attempt.
    await prisma.eventDelivery.updateMany({
      where: { projectId },
      data: { attemptCount: 2 },
    });
    respond();
    await delivering;
    expect(await read(job)).toMatchObject({
      status: 'processing',
      attempts: [],
    });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('sends nothing, and stays pending, if the secret cannot be read', async () => {
    const { job } = await createDelivery();
    const wrongKey = new ConfigService<never, true>({
      ...env,
      ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    });
    await expect(
      new DeliveryService(prisma, metrics, wrongKey).deliver(job),
    ).rejects.toThrow();
    expect(received).toHaveLength(0);
    expect(await read(job)).toMatchObject({
      status: 'pending',
      attemptCount: 0,
    });
  });

  it('lets a delivery wait without counting an attempt', async () => {
    const { job } = await createDelivery();
    await Promise.all([
      service.postpone(job, 30_000),
      service.postpone(job, 30_000),
    ]);
    const delivery = await read(job);
    expect(delivery).toMatchObject({ status: 'pending', attemptCount: 0 });
    // Only one row, although the job came twice.
    expect(delivery.outboxEvents).toMatchObject([
      { availableAt: delivery.nextAttemptAt, publishedAt: null },
    ]);
    const wait = delivery.nextAttemptAt!.getTime() - Date.now();
    expect(wait).toBeGreaterThan(25_000);
    expect(wait).toBeLessThan(35_000);
    await service.deliver(job); // too early
    expect(received).toHaveLength(0);
  });

  it('postpones nothing that is finished', async () => {
    const { job } = await createDelivery();
    await service.deliver(job);
    await service.postpone(job, 1000);
    expect(await read(job)).toMatchObject({
      status: 'succeeded',
      nextAttemptAt: null,
      outboxEvents: [],
    });
  });

  it('counts attempts by result, and only times the first one', async () => {
    metrics.registry.resetMetrics();
    const { job } = await createDelivery();
    answer = (_, response) => response.writeHead(503).end();
    await service.deliver(job);
    await prisma.eventDelivery.updateMany({
      where: { id: job.deliveryId },
      data: { nextAttemptAt: aMomentAgo() },
    });
    answer = (_, response) => response.end('ok');
    await service.deliver(job);
    const other = await createDelivery();
    answer = (_, response) => response.writeHead(404).end();
    await service.deliver(other.job);

    expect((await metrics.attempts.get()).values).toEqual([
      { labels: { outcome: 'retry', reason: '5xx' }, value: 1 },
      { labels: { outcome: 'succeeded', reason: '2xx' }, value: 1 },
      { labels: { outcome: 'dead', reason: '4xx' }, value: 1 },
    ]);
    const text = await metrics.registry.metrics();
    expect(text).toContain('hookflow_webhook_duration_seconds_count 3');
    expect(text).toContain('hookflow_first_attempt_delay_seconds_count 2');
  });

  it(
    'keeps up with one busy endpoint, without going back to PostgreSQL',
    { timeout: 20_000 },
    async () => {
      const redis = new Redis(redisUrl.href, { maxRetriesPerRequest: null });
      const queue = new Queue(DELIVERY_QUEUE, { connection: redis });
      await queue.obliterate({ force: true });
      const worker = new DeliveryWorker(service, metrics, config);
      const errors = vi.spyOn(Logger.prototype, 'error');
      metrics.registry.resetMetrics();
      try {
        let open = 0;
        let most = 0;
        answer = (_, response) => {
          most = Math.max(most, ++open);
          void sleep(200).then(() => {
            open--;
            response.end('ok');
          });
        };
        const { projectId, endpointId, job } = await createDelivery();
        const events = Array.from({ length: 199 }, () => ({
          projectId,
          id: randomUUID(),
          eventType: 'test',
          payload: {},
        }));
        await prisma.event.createMany({ data: events });
        const deliveries = events.map(({ id }) => ({
          projectId,
          id: randomUUID(),
          eventId: id,
          endpointId,
          nextAttemptAt: aMomentAgo(),
        }));
        await prisma.eventDelivery.createMany({ data: deliveries });
        await queue.addBulk(
          [job.deliveryId, ...deliveries.map(({ id }) => id)].map(
            (deliveryId) => ({
              name: 'deliver',
              data: { projectId, deliveryId, endpointId },
            }),
          ),
        );
        worker.onApplicationBootstrap();
        const succeeded = () =>
          prisma.eventDelivery.count({
            where: { projectId, status: 'succeeded', attemptCount: 1 },
          });
        // Ten rounds of 20 need two seconds, but a busy machine needs longer.
        await vi.waitFor(
          async () => expect(await succeeded()).toBe(200),
          15_000,
        );
        expect(most).toBeLessThanOrEqual(20);
        expect(most).toBeGreaterThan(10);
        expect(await prisma.outboxEvent.count({ where: { projectId } })).toBe(
          0,
        );
        expect(errors).not.toHaveBeenCalled();
      } finally {
        await worker.beforeApplicationShutdown();
        await queue.obliterate({ force: true });
        redis.disconnect();
      }
    },
  );

  it('goes through the queue, survives our own errors, and finishes before stopping', async () => {
    const redis = new Redis(redisUrl.href, { maxRetriesPerRequest: null });
    const queue = new Queue(DELIVERY_QUEUE, { connection: redis });
    await queue.obliterate({ force: true });
    // Other tests leave rows behind, and the publisher takes the oldest first.
    await prisma.outboxEvent.deleteMany();
    const deliveryQueue = new DeliveryQueue(config);
    const publisher = new OutboxPublisher(prisma, deliveryQueue);
    const worker = new DeliveryWorker(service, metrics, config);
    try {
      await vi.waitFor(() => expect(deliveryQueue.isReady).toBe(true));
      answer = (_, response) =>
        void sleep(300).then(() => response.end('slow'));
      const { job } = await createDelivery();
      await prisma.outboxEvent.create({
        data: { ...job, availableAt: aMomentAgo() },
      });
      // As if PostgreSQL were down for the first try.
      vi.spyOn(service, 'deliver').mockRejectedValueOnce(new Error('down'));
      const log = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      worker.onApplicationBootstrap();
      await publisher.publishBatch();
      await vi.waitFor(() => expect(received).toHaveLength(1), 5000);
      expect(log).toHaveBeenCalledOnce();
      await worker.beforeApplicationShutdown();
      expect(await read(job)).toMatchObject({
        status: 'succeeded',
        attempts: [{ responseBody: 'slow' }],
      });
      expect(await queue.count()).toBe(0);
    } finally {
      await worker.beforeApplicationShutdown();
      await queue.obliterate({ force: true });
      deliveryQueue.onApplicationShutdown();
      redis.disconnect();
    }
  });
});
