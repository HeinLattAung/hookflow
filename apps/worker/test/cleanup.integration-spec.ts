import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../src/database/prisma.service.js';
import { CleanupService } from '../src/recovery/cleanup.service.js';
import { addSecret, config, createEndpoint } from './fixtures.js';

const HOUR = 60 * 60_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

describe('cleanup', () => {
  const prisma = new PrismaService(config);
  const cleanup = new CleanupService(prisma);
  let projectId: string;
  let endpointId: string;
  let eventId: string;
  let deliveryId: string;

  beforeEach(async () => {
    await prisma.refreshToken.deleteMany();
    await prisma.event.deleteMany();
    ({ projectId, endpointId } = await createEndpoint(
      prisma,
      'https://example.com',
    ));
    ({ id: eventId } = await prisma.event.create({
      data: { projectId, eventType: 'test', payload: {}, createdAt: ago(9999) },
    }));
    ({ id: deliveryId } = await prisma.eventDelivery.create({
      data: { projectId, eventId, endpointId, createdAt: ago(9999) },
    }));
  });
  afterAll(() => prisma.onApplicationShutdown());

  it('deletes expired refresh tokens, but keeps used ones until then', async () => {
    const { id: userId } = await prisma.user.create({
      data: { email: `${randomUUID()}@x.com`, name: 'Test', passwordHash: 'x' },
    });
    const token = (expiresAt: Date) => ({
      userId,
      familyId: randomUUID(),
      tokenHash: randomBytes(32),
      usedAt: ago(100), // using it again must still end the session
      expiresAt,
    });
    await prisma.refreshToken.createMany({
      data: [token(ago(2)), token(ago(0.5)), token(ago(-1))],
    });
    expect(await cleanup.deleteBatches()).toMatchObject({
      'refresh tokens': 1,
    });
    expect(await prisma.refreshToken.count()).toBe(2);
  });

  it('deletes expired idempotency keys, but not their events', async () => {
    const key = (name: string, expiresAt: Date) => ({
      projectId,
      eventId,
      key: name,
      requestHash: randomBytes(32),
      expiresAt,
    });
    await prisma.idempotencyKey.createMany({
      data: [key('old', ago(2)), key('current', ago(-1))],
    });
    expect(await cleanup.deleteBatches()).toMatchObject({
      'idempotency keys': 1,
    });
    const left = await prisma.idempotencyKey.findMany();
    expect(left.map(({ key }) => key)).toEqual(['current']);
    expect(await prisma.event.count()).toBe(1);
  });

  it('deletes signing secrets that were rotated out, not valid ones', async () => {
    await addSecret(prisma, projectId, endpointId, ago(2));
    await addSecret(prisma, projectId, endpointId, ago(-2));
    expect(await cleanup.deleteBatches()).toMatchObject({
      'signing secrets': 1,
    });
    expect(await prisma.endpointSecret.count({ where: { projectId } })).toBe(2);
  });

  it('deletes outbox rows a day after they were published', async () => {
    const row = (publishedAt: Date | null) => ({
      projectId,
      deliveryId,
      availableAt: ago(100),
      publishedAt,
    });
    await prisma.outboxEvent.createMany({
      data: [row(ago(25)), row(ago(23)), row(null)],
    });
    expect(await cleanup.deleteBatches()).toMatchObject({ 'outbox rows': 1 });
    expect(await prisma.outboxEvent.count()).toBe(2);
    expect(await prisma.eventDelivery.count()).toBe(1);
  });

  it('works in batches, which several workers can share', async () => {
    await prisma.outboxEvent.createMany({
      data: Array.from({ length: 2500 }, () => ({
        projectId,
        deliveryId,
        publishedAt: ago(25),
      })),
    });
    const both = await Promise.all([
      cleanup.deleteBatches(),
      cleanup.deleteBatches(),
    ]);
    for (const deleted of both) {
      expect(deleted['outbox rows']).toBeLessThanOrEqual(1000);
    }
    while ((await cleanup.deleteBatches())['outbox rows'] > 0);
    expect(await prisma.outboxEvent.count()).toBe(0);
  });
});
