import type { DeliveryStatus } from '@hookflow/database';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { createApp, TestUser } from './helpers.js';

describe('dead letters and replay (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: TestUser;
  let organizationId: string;
  let projectId: string;
  let endpointId: string;
  let path: string;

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
    path = `/v1/projects/${projectId}`;
    ({ id: endpointId } = await prisma.endpoint.create({
      data: { projectId, url: 'https://example.com', subscribedEvents: ['*'] },
    }));
  });

  async function createDelivery(status: DeliveryStatus = 'dead') {
    const event = await prisma.event.create({
      data: { projectId, eventType: 'order.created', payload: {} },
    });
    const finished = status !== 'pending';
    return prisma.eventDelivery.create({
      data: {
        projectId,
        eventId: event.id,
        endpointId,
        status,
        nextAttemptAt: finished ? null : new Date(),
        finishedAt: finished ? new Date() : null,
      },
    });
  }

  const listed = async (query: string) => {
    const { body } = await owner
      .call('get', `${path}/deliveries?${query}`)
      .expect(200);
    return body as { data: { id: string }[]; nextCursor: string | null };
  };
  const ids = async (query: string) =>
    (await listed(query)).data.map(({ id }) => id);

  it('lists deliveries by status, endpoint and event, page by page', async () => {
    const first = await createDelivery();
    const second = await createDelivery();
    const succeeded = await createDelivery('succeeded');
    expect(await ids('')).toEqual([succeeded.id, second.id, first.id]);
    expect(await ids('status=dead')).toEqual([second.id, first.id]);
    expect(await ids(`eventId=${first.eventId}`)).toEqual([first.id]);
    expect(await ids(`endpointId=${first.id}`)).toEqual([]);
    const page = await listed('status=dead&limit=1');
    expect(page.data).toMatchObject([
      { id: second.id, eventType: 'order.created', attemptTimes: [] },
    ]);
    expect(await ids(`status=dead&cursor=${page.nextCursor}`)).toEqual([
      first.id,
    ]);
    await owner.call('get', `${path}/deliveries?status=lost`).expect(400);
  });

  it('replays one delivery as a new one', async () => {
    const old = await createDelivery();
    const { body } = await owner
      .call('post', `${path}/deliveries/${old.id}/replay`)
      .expect(202);
    const { deliveryId, replayId } = body as Record<string, string>;
    const created = await prisma.eventDelivery.findUniqueOrThrow({
      where: { projectId_id: { projectId, id: deliveryId! } },
      include: { outboxEvents: true },
    });
    expect(created).toMatchObject({
      eventId: old.eventId,
      endpointId,
      replayRequestId: replayId,
      status: 'pending',
      attemptCount: 0,
    });
    expect(created.outboxEvents).toHaveLength(1);

    // The old one stays dead, but no longer needs attention.
    expect(await ids('status=dead')).toEqual([old.id]);
    expect(await ids('status=dead&latest=true')).toEqual([]);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { projectId, action: 'delivery.replayed' },
    });
    expect(audit).toMatchObject({ targetId: old.id, actorUserId: owner.id });
  });

  it('sends one webhook when replay is clicked many times at once', async () => {
    // Many rounds, because one race can go well by luck.
    for (let round = 0; round < 15; round++) {
      const { id, eventId } = await createDelivery();
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          owner.call('post', `${path}/deliveries/${id}/replay`),
        ),
      );
      const count = (code: number) =>
        responses.filter(({ status }) => status === code).length;
      expect([count(202), count(409)]).toEqual([1, 4]);
      expect(await prisma.eventDelivery.count({ where: { eventId } })).toBe(2);
    }
  });

  it('refuses unfinished deliveries and disabled endpoints', async () => {
    const pending = await createDelivery('pending');
    await owner
      .call('post', `${path}/deliveries/${pending.id}/replay`)
      .expect(409);
    const { id } = await createDelivery();
    await prisma.endpoint.updateMany({
      where: { projectId },
      data: { enabled: false },
    });
    await owner.call('post', `${path}/deliveries/${id}/replay`).expect(409);
  });

  it('saves a bulk replay and shows its progress', async () => {
    const filter = { endpointId, createdAfter: '2026-01-01T00:00:00Z' };
    const { body } = await owner
      .call('post', `${path}/replays`, filter)
      .expect(202);
    const { id } = body as { id: string };
    expect(body).toMatchObject({ status: 'pending', filter });

    const { eventId } = await createDelivery();
    await prisma.eventDelivery.create({
      data: { projectId, eventId, endpointId, replayRequestId: id },
    });
    const { body: progress } = await owner
      .call('get', `${path}/replays/${id}`)
      .expect(200);
    expect(progress).toMatchObject({ id, deliveries: { pending: 1 } });
    const { body: list } = await owner
      .call('get', `${path}/replays`)
      .expect(200);
    expect(list).toMatchObject({
      data: [{ id, deliveries: { pending: 1 } }],
    });
  });

  it('runs one bulk replay per project at a time', async () => {
    const responses = await Promise.all(
      Array.from({ length: 6 }, () =>
        owner.call('post', `${path}/replays`, {}),
      ),
    );
    const accepted = responses.filter(({ status }) => status === 202);
    const refused = responses.filter(({ status }) => status === 409);
    expect([accepted.length, refused.length]).toEqual([1, 5]);
  });

  it('rejects a bad filter', async () => {
    for (const filter of [
      { endpointId: 'x' },
      { createdAfter: 'yesterday' },
      { status: 'succeeded' },
    ]) {
      await owner.call('post', `${path}/replays`, filter).expect(400);
    }
  });

  it('needs the developer role, and the right project', async () => {
    const { id } = await createDelivery();
    const viewer = await owner.addMember(organizationId, 'viewer');
    await viewer.call('get', `${path}/deliveries`).expect(200);
    await viewer.call('post', `${path}/replays`, {}).expect(403);
    await viewer.call('post', `${path}/deliveries/${id}/replay`).expect(403);

    const other = `/v1/projects/${await owner.createProject(organizationId, `o-${projects}`)}`;
    await owner.call('post', `${other}/deliveries/${id}/replay`).expect(404);
    const { body } = await owner.call('get', `${other}/deliveries`);
    expect(body).toMatchObject({ data: [] });
  });
});
