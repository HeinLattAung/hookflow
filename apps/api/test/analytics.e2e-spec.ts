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
      responseMs: { p50: 200, p95: 290 },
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
