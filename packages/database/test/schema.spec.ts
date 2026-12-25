import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createPrismaClient } from '../src/index.js';

const databaseUrl = inject('databaseUrl');
const db = createPrismaClient(databaseUrl);

afterAll(() => db.$disconnect());

async function createTenant() {
  const user = await db.user.create({
    data: {
      email: `${randomUUID()}@example.com`,
      passwordHash: 'x',
      name: 'Test',
    },
  });
  const organization = await db.organization.create({
    data: { name: 'Test', slug: randomUUID() },
  });
  const project = await db.project.create({
    data: { organizationId: organization.id, name: 'Test', slug: 'test' },
  });
  const projectId = project.id;
  const endpoint = await db.endpoint.create({
    data: { projectId, url: 'https://example.com', subscribedEvents: ['*'] },
  });
  const event = await db.event.create({
    data: { projectId, eventType: 'order.created', payload: {} },
  });
  return { user, organization, projectId, endpoint, event };
}

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const newDelivery = ({ projectId, event, endpoint }: Tenant) => ({
  projectId,
  eventId: event.id,
  endpointId: endpoint.id,
});

const newSecret = ({ projectId, endpoint }: Tenant) => ({
  projectId,
  endpointId: endpoint.id,
  ciphertext: randomBytes(32),
  nonce: randomBytes(12),
  authTag: randomBytes(16),
  keyVersion: 1,
});

let a: Tenant;
let b: Tenant;
beforeAll(async () => {
  [a, b] = await Promise.all([createTenant(), createTenant()]);
});

describe('tenant isolation', () => {
  it('rejects a delivery that uses another project’s event', async () => {
    await expect(
      db.eventDelivery.create({
        data: { ...newDelivery(a), eventId: b.event.id },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects a delivery to another project’s endpoint', async () => {
    await expect(
      db.eventDelivery.create({
        data: { ...newDelivery(a), endpointId: b.endpoint.id },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('does not find another project’s event by id', async () => {
    const id = b.event.id;
    expect(
      await db.event.findUnique({
        where: { projectId_id: { projectId: a.projectId, id } },
      }),
    ).toBeNull();
  });

  it('rejects an audit entry for another organization’s project', async () => {
    await expect(
      db.auditLog.create({
        data: {
          organizationId: a.organization.id,
          projectId: b.projectId,
          action: 'test',
          targetType: 'test',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });
});

describe('deliveries', () => {
  it('allows one original delivery, and one per replay request', async () => {
    const tenant = await createTenant();
    const data = newDelivery(tenant);
    await db.eventDelivery.create({ data });
    await expect(db.eventDelivery.create({ data })).rejects.toMatchObject({
      code: 'P2002',
    });

    const replay = () =>
      db.replayRequest.create({
        data: {
          projectId: tenant.projectId,
          requestedByUser: tenant.user.id,
          filter: {},
        },
      });
    const [first, second] = [await replay(), await replay()];
    await db.eventDelivery.create({
      data: { ...data, replayRequestId: first.id },
    });
    await db.eventDelivery.create({
      data: { ...data, replayRequestId: second.id },
    });
    await expect(
      db.eventDelivery.create({ data: { ...data, replayRequestId: first.id } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('lets only one of many concurrent workers claim a delivery', async () => {
    const tenant = await createTenant();
    const { projectId, id } = await db.eventDelivery.create({
      data: newDelivery(tenant),
    });
    const claims = await Promise.all(
      Array.from({ length: 10 }, () =>
        db.eventDelivery.updateMany({
          where: { projectId, id, status: 'pending' },
          data: {
            status: 'processing',
            nextAttemptAt: null,
            lockedUntil: new Date(Date.now() + 60_000),
            attemptCount: { increment: 1 },
          },
        }),
      ),
    );
    expect(claims.filter(({ count }) => count === 1)).toHaveLength(1);
    const claimed = await db.eventDelivery.findUniqueOrThrow({
      where: { projectId_id: { projectId, id } },
    });
    expect(claimed.attemptCount).toBe(1);
  });

  it('rejects a processing delivery without a lease', async () => {
    await expect(
      db.eventDelivery.create({
        data: {
          ...newDelivery(await createTenant()),
          status: 'processing',
          nextAttemptAt: null,
        },
      }),
    ).rejects.toThrow(/event_deliveries_check1/);
  });
});

describe('events', () => {
  it('keeps the exact payload text when it is read as text', async () => {
    const payload = '{"b":1.10,  "a":12345678901234567890}';
    const id = randomUUID();
    await db.$executeRaw`
      INSERT INTO events (project_id, id, event_type, payload)
      VALUES (${a.projectId}::uuid, ${id}::uuid, 'order.created', ${payload}::json)`;
    const rows = await db.$queryRaw<{ payload: string }[]>`
      SELECT payload::text FROM events
      WHERE project_id = ${a.projectId}::uuid AND id = ${id}::uuid`;
    expect(rows).toEqual([{ payload }]);
  });

  it('rejects a payload over 256 KB', async () => {
    await expect(
      db.event.create({
        data: {
          projectId: a.projectId,
          eventType: 'big',
          payload: 'x'.repeat(262_144),
        },
      }),
    ).rejects.toThrow(/events_payload_check/);
  });

  it('accepts an idempotency key once when requests race', async () => {
    const accept = () =>
      db.$transaction(async (tx) => {
        const eventId = randomUUID();
        const { count } = await tx.idempotencyKey.createMany({
          data: {
            projectId: a.projectId,
            key: 'order-1',
            requestHash: createHash('sha256').update('body').digest(),
            eventId,
            expiresAt: new Date(Date.now() + 86_400_000),
          },
          skipDuplicates: true,
        });
        if (count === 0) return false;
        await tx.event.create({
          data: {
            projectId: a.projectId,
            id: eventId,
            eventType: 'raced',
            payload: {},
          },
        });
        return true;
      });
    const results = await Promise.all([accept(), accept(), accept()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(
      await db.event.count({
        where: { projectId: a.projectId, eventType: 'raced' },
      }),
    ).toBe(1);
  });
});

describe('accounts and secrets', () => {
  it('treats emails as equal regardless of case', async () => {
    await expect(
      db.user.create({
        data: {
          email: a.user.email.toUpperCase(),
          passwordHash: 'x',
          name: 'Copy',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows one current secret per endpoint, plus rotated ones', async () => {
    await db.endpointSecret.create({
      data: { ...newSecret(a), expiresAt: new Date() },
    });
    await db.endpointSecret.create({ data: newSecret(a) });
    await expect(
      db.endpointSecret.create({ data: newSecret(a) }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});

it('has no drift between the migrations and schema.prisma', () => {
  const diff = spawnSync(
    'pnpm',
    // prettier-ignore
    ['exec', 'prisma', 'migrate', 'diff', '--from-config-datasource',
      '--to-schema', 'prisma/schema.prisma', '--script', '--exit-code'],
    { env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: 'utf8' },
  );
  expect(diff.status, diff.stdout + diff.stderr).toBe(0);
}, 20_000);
