import type { DeliveryStatus } from '@hookflow/database';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { v7 as uuidv7 } from 'uuid';
import { PrismaService } from '../src/database/prisma.service.js';
import { createApp, TestUser } from './helpers.js';

const HOUR = 3_600_000;

describe('analytics (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: TestUser;
  let organizationId: string;
  let projectId: string;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    owner = await TestUser.register(app);
    organizationId = await owner.createOrganization();
  });
  afterAll(() => app.close());

  let projects = 0;
  beforeEach(async () => {
    projectId = await owner.createProject(organizationId, `p-${++projects}`);
  });

  const createEndpoint = async (project = projectId) =>
    (
      await prisma.endpoint.create({
        data: {
          projectId: project,
          url: 'https://example.com',
          subscribedEvents: ['*'],
        },
      })
    ).id;

  async function add(
    endpointId: string,
    status: DeliveryStatus,
    hoursAgo: number,
    durations: number[] = [],
    project = projectId,
  ) {
    const createdAt = new Date(Date.now() - hoursAgo * HOUR);
    const id = () => uuidv7({ msecs: createdAt.getTime() });
    const event = await prisma.event.create({
      data: {
        projectId: project,
        id: id(),
        eventType: 'x',
        payload: {},
        createdAt,
      },
    });
    await prisma.eventDelivery.create({
      data: {
        projectId: project,
        id: id(),
        eventId: event.id,
        endpointId,
        status,
        createdAt,
        attemptCount: durations.length,
        nextAttemptAt: status === 'pending' ? createdAt : null,
        finishedAt: status === 'pending' ? null : createdAt,
        attempts: {
          create: durations.map((durationMs, index) => ({
            attemptNumber: index + 1,
            startedAt: createdAt,
            durationMs,
            responseStatus: 200,
          })),
        },
      },
    });
  }

  interface Bucket {
    start: string;
    succeeded: number;
    dead: number;
  }
  const read = async (query = '', status = 200) => {
    const { body } = await owner
      .call('get', `/v1/projects/${projectId}/analytics${query}`)
      .expect(status);
    return body as { buckets: Bucket[]; since: string; until: string };
  };

  it('counts results in total, over time and by endpoint', async () => {
    const [first, second] = [await createEndpoint(), await createEndpoint()];
    await add(first, 'succeeded', 0, [100]);
    await add(first, 'succeeded', 2, [300]);
    await add(first, 'succeeded', 2, [200]);
    await add(first, 'dead', 2);
    await add(second, 'pending', 3);
    await add(second, 'canceled', 3);
    await add(first, 'dead', 30); // before the period
    const other = await owner.createProject(organizationId, `o-${projects}`);
    await add(await createEndpoint(other), 'succeeded', 1, [9999], other);

    const body = await read();
    expect(body).toMatchObject({
      events: 6,
      deliveries: { succeeded: 3, unfinished: 1, dead: 1, canceled: 1 },
      successRate: 0.75,
      responseMs: { p50: 200, p95: 300 },
      bucketSeconds: 3600,
    });
    expect(body).toHaveProperty('endpoints', [
      expect.objectContaining({ endpointId: first, successRate: 0.75 }),
      expect.objectContaining({
        endpointId: second,
        successRate: null,
        responseMs: null,
      }),
    ]);
    const { buckets } = body;
    expect(buckets).toHaveLength(24);
    expect(buckets[23]).toMatchObject({ succeeded: 1, dead: 0 });
    expect(buckets[21]).toMatchObject({ succeeded: 2, dead: 1 });
    expect(buckets[0]).toMatchObject({ start: body.since });
  });

  it('counts late deliveries as delivered', async () => {
    const endpointId = await createEndpoint();
    await add(endpointId, 'succeeded', 2, [100]);
    await add(endpointId, 'succeeded', 2, [100, 100]);
    await add(endpointId, 'dead', 2, [100, 100]);
    const counts = { succeeded: 2, late: 1, dead: 1 };
    const { buckets, ...body } = await read();
    expect(buckets[21]).toMatchObject(counts);
    expect(body).toMatchObject({
      deliveries: counts,
      endpoints: [{ buckets: [{ index: 21, ...counts }], routes: null }],
    });
  });

  it('shows single deliveries for the last hour, unless there are too many', async () => {
    const [calm, busy] = [await createEndpoint(), await createEndpoint()];
    await add(calm, 'succeeded', 0.2, [100]);
    await add(calm, 'succeeded', 0.5, [100, 100]);
    await add(calm, 'dead', 0.4, [100]);
    await add(calm, 'pending', 0.3);
    await add(calm, 'dead', 1.5, [100]); // before the period
    for (let i = 0; i < 61; i++) await add(busy, 'dead', 0.1, [1]);
    const body = await read('?range=1h');
    expect(body.buckets).toHaveLength(60);
    const { endpoints } = body as unknown as {
      endpoints: { endpointId: string; routes: unknown[] | null }[];
    };
    const routesOf = (id: string) =>
      endpoints.find(({ endpointId }) => endpointId === id)?.routes;
    expect(routesOf(calm)).toEqual([
      expect.objectContaining({ eventType: 'x', status: 'succeeded' }),
      expect.objectContaining({ status: 'dead', attemptCount: 1 }),
    ]);
    expect(routesOf(calm)?.[0]).toMatchObject({
      attemptTimes: [expect.any(String), expect.any(String)],
    });
    expect(routesOf(busy)).toBeNull();
  });

  it('counts the failures that someone can still act on, of any age', async () => {
    const [first, second] = [await createEndpoint(), await createEndpoint()];
    await add(first, 'dead', 1);
    await add(first, 'dead', 24 * 40);
    await add(second, 'dead', 1);
    expect(await read('?range=1h')).toMatchObject({
      openFailures: [
        { endpointId: first, count: 2 },
        { endpointId: second, count: 1 },
      ],
    });
    // Sent again, so the old failure needs nobody.
    const old = await prisma.eventDelivery.findFirstOrThrow({
      where: { projectId, endpointId: first },
    });
    await owner
      .call('post', `/v1/projects/${projectId}/deliveries/${old.id}/replay`)
      .expect(202);
    await prisma.endpoint.update({
      where: { projectId_id: { projectId, id: second } },
      data: { enabled: false },
    });
    expect(await read()).toMatchObject({
      openFailures: [{ endpointId: first, count: 1 }],
    });
    // The menu asks for this alone.
    const { body } = await owner
      .call('get', `/v1/projects/${projectId}/analytics/open-failures`)
      .expect(200);
    expect(body).toEqual([{ endpointId: first, count: 1 }]);
    const stranger = await TestUser.register(app);
    await stranger
      .call('get', `/v1/projects/${projectId}/analytics/open-failures`)
      .expect(404);
  });

  it('compresses long lists too', async () => {
    await add(await createEndpoint(), 'dead', 1);
    for (const list of ['events', 'deliveries']) {
      const { headers, body } = await owner
        .call('get', `/v1/projects/${projectId}/${list}`)
        .set('Accept-Encoding', 'gzip')
        .expect(200);
      expect(headers['content-encoding']).toBe('gzip');
      expect(body).toMatchObject({ data: [{ eventType: 'x' }] });
    }
  });

  it('is compressed only for who understands it', async () => {
    const path = `/v1/projects/${projectId}/analytics`;
    const zipped = await owner
      .call('get', path)
      .set('Accept-Encoding', 'gzip')
      .expect(200);
    expect(zipped.headers).toMatchObject({
      'content-encoding': 'gzip',
      'content-type': expect.stringContaining('application/json'),
      vary: expect.stringContaining('Accept-Encoding'),
    });
    const plain = await owner
      .call('get', path)
      .set('Accept-Encoding', 'identity')
      .expect(200);
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(zipped.body).toMatchObject({
      events: 0,
      buckets: plain.body.buckets,
    });
  });

  it('lists each event with the results of its deliveries', async () => {
    await add(await createEndpoint(), 'dead', 1);
    const { body } = await owner
      .call('get', `/v1/projects/${projectId}/events`)
      .expect(200);
    expect(body).toMatchObject({
      data: [{ eventType: 'x', deliveries: [{ status: 'dead' }] }],
    });
  });

  it('answers with zeros for an empty project', async () => {
    expect(await read('?range=30d')).toMatchObject({
      events: 0,
      successRate: null,
      responseMs: null,
      endpoints: [],
    });
  });

  it('starts days at the midnight of the reader', async () => {
    await add(await createEndpoint(), 'succeeded', 29 * 24 - 1);
    const { buckets, since, until } = await read('?range=30d&utcOffset=390');
    expect(since).toMatch(/T17:30:00.000Z$/); // midnight at UTC+6:30
    expect(new Date(until).getTime()).toBeGreaterThan(Date.now());
    expect(buckets).toHaveLength(30);
    expect(buckets.reduce((sum, b) => sum + b.succeeded, 0)).toBe(1);
  });

  it('rejects an unknown range', async () => {
    await read('?range=1y', 400);
  });
});
