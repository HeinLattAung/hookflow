import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  createServer,
  type IncomingHttpHeaders,
  type RequestListener,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { DELIVERY_QUEUE, sealSecret } from '@hookflow/shared';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { inject } from 'vitest';
import { PrismaService } from '../src/database/prisma.service.js';
import { DeliveryService } from '../src/delivery/delivery.service.js';
import { DeliveryWorker } from '../src/delivery/delivery-worker.js';
import { DeliveryQueue } from '../src/outbox/delivery-queue.js';
import { OutboxPublisher } from '../src/outbox/outbox-publisher.js';

const redisUrl = new URL(inject('redisUrl'));
redisUrl.pathname = '/15';
const encryptionKey = randomBytes(32);
const env = {
  DATABASE_URL: inject('databaseUrl'),
  REDIS_URL: redisUrl.href,
  ENCRYPTION_KEY: encryptionKey.toString('base64'),
};
const config = new ConfigService<never, true>(env);

describe('delivery', () => {
  const prisma = new PrismaService(config);
  const service = new DeliveryService(prisma, config);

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
    nextAttemptAt = new Date(),
  } = {}) {
    const organization = await prisma.organization.create({
      data: { name: 'Test', slug: randomUUID() },
    });
    const { id: projectId } = await prisma.project.create({
      data: { organizationId: organization.id, name: 'Test', slug: 'test' },
    });
    const { id: endpointId } = await prisma.endpoint.create({
      data: { projectId, url, subscribedEvents: ['*'] },
    });
    const secret = await addSecret(projectId, endpointId);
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

  async function addSecret(
    projectId: string,
    endpointId: string,
    expiresAt?: Date,
  ) {
    const secret = `whsec_${randomUUID()}`;
    await prisma.endpointSecret.create({
      data: {
        projectId,
        endpointId,
        expiresAt,
        keyVersion: 1,
        ...sealSecret(secret, encryptionKey, endpointId),
      },
    });
    return secret;
  }

  const read = ({ projectId, deliveryId }: Delivery['job']) =>
    prisma.eventDelivery.findUniqueOrThrow({
      where: { projectId_id: { projectId, id: deliveryId } },
      include: { attempts: true },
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
      projectId,
      endpointId,
      new Date(Date.now() + 60_000),
    );
    const expired = await addSecret(projectId, endpointId, new Date());
    await service.deliver(job);

    const { headers, body } = received[0]!;
    const timestamp = headers['x-hookflow-timestamp'] as string;
    const sent = (headers['x-hookflow-signature'] as string).split(',');
    expect(sent.sort()).toEqual(
      [secret, old].map((key) => signature(key, timestamp, body)).sort(),
    );
    expect(sent).not.toContain(signature(expired, timestamp, body));
  });

  it.each([302, 404, 500])('treats %i as a failure', async (status) => {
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

  it('gives up on a receiver that does not answer', async () => {
    answer = () => undefined;
    const { job } = await createDelivery();
    await service.deliver(job, 200);
    const delivery = await read(job);
    expect(delivery).toMatchObject({
      status: 'dead',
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
      status: 'dead',
      attempts: [{ responseStatus: null, errorCode }],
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
      new DeliveryService(prisma, wrongKey).deliver(job),
    ).rejects.toThrow();
    expect(received).toHaveLength(0);
    expect(await read(job)).toMatchObject({
      status: 'pending',
      attemptCount: 0,
    });
  });

  it('goes through the queue, survives our own errors, and finishes before stopping', async () => {
    const redis = new Redis(redisUrl.href, { maxRetriesPerRequest: null });
    const queue = new Queue(DELIVERY_QUEUE, { connection: redis });
    await queue.obliterate({ force: true });
    const deliveryQueue = new DeliveryQueue(config);
    const publisher = new OutboxPublisher(prisma, deliveryQueue);
    const worker = new DeliveryWorker(service, config);
    try {
      await vi.waitFor(() => expect(deliveryQueue.isReady).toBe(true));
      answer = (_, response) =>
        void sleep(300).then(() => response.end('slow'));
      const { job } = await createDelivery();
      await prisma.outboxEvent.create({ data: job });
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
