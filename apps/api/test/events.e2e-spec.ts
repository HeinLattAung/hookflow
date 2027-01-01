import type { ApiEnv } from '@hookflow/config';
import { SecretKeyring } from '@hookflow/shared';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { createApp, TestUser } from './helpers.js';

interface Endpoint {
  id: string;
  secret: string;
}

describe('endpoints and events (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: TestUser;
  let organizationId: string;
  let projectId: string;
  let apiKey: string;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    owner = await TestUser.register(app);
    organizationId = await owner.createOrganization();
  });
  afterAll(() => app.close());

  // A fresh project per test, so counts are exact.
  let projects = 0;
  beforeEach(async () => {
    projectId = await owner.createProject(organizationId, `p-${++projects}`);
    apiKey = await createKey(projectId);
  });

  async function createKey(project: string): Promise<string> {
    const { body } = await owner
      .call('post', `/v1/projects/${project}/api-keys`, { name: 'Test' })
      .expect(201);
    return (body as { key: string }).key;
  }

  const endpointsPath = () => `/v1/projects/${projectId}/endpoints`;

  async function createEndpoint(input: object = {}): Promise<Endpoint> {
    const { body } = await owner
      .call('post', endpointsPath(), {
        url: 'https://example.com/hook',
        subscribedEvents: ['*'],
        ...input,
      })
      .expect(201);
    return body as Endpoint;
  }

  const send = (
    body: string | Buffer,
    headers: Record<string, string> = {},
    key = apiKey,
  ) =>
    request(app.getHttpServer())
      .post('/v1/events')
      .set({
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        ...headers,
      })
      .send(body);

  const event = (data: object = { id: 1 }, eventType = 'order.created') =>
    JSON.stringify({ eventType, data });
  const idOf = (response: request.Response) =>
    (response.body as { eventId: string }).eventId;
  const counts = async () => ({
    events: await prisma.event.count({ where: { projectId } }),
    deliveries: await prisma.eventDelivery.count({ where: { projectId } }),
    outbox: await prisma.outboxEvent.count({ where: { projectId } }),
    keys: await prisma.idempotencyKey.count({ where: { projectId } }),
  });

  describe('endpoints', () => {
    it('shows the signing secret once and stores it encrypted', async () => {
      const { id, secret } = await createEndpoint();
      expect(secret).toMatch(/^whsec_[\w-]{43}$/);
      const { text } = await owner
        .call('get', `${endpointsPath()}/${id}`)
        .expect(200);
      expect(text).not.toContain(secret);

      const row = await prisma.endpointSecret.findFirstOrThrow({
        where: { projectId, endpointId: id },
      });
      const keyring = SecretKeyring.fromConfig(
        app.get<ConfigService<ApiEnv, true>>(ConfigService),
      );
      expect(Buffer.from(row.ciphertext).toString()).not.toContain(secret);
      expect(keyring.open(row, id)).toBe(secret);
    });

    it.each([
      { url: 'ftp://example.com' },
      { url: 'https://user:pass@example.com' },
      { url: 'not a url' },
      { url: 'http://localhost:4000' },
      { url: 'http://169.254.169.254/latest/meta-data' },
      { url: 'https://[::ffff:10.0.0.1]/' },
      { subscribedEvents: [] },
      { subscribedEvents: ['bad type'] },
      { subscribedEvents: ['order.created', 'order.created'] },
    ])('rejects %j and says why in plain words', async (input) => {
      const { body } = await owner
        .call('post', endpointsPath(), {
          url: 'https://example.com',
          subscribedEvents: ['*'],
          ...input,
        })
        .expect(400);
      const { message } = body as { message: string | string[] };
      // The dashboard shows it below the field.
      expect([message].flat().join()).not.toMatch(/expected|invalid/i);
    });

    it('cannot be changed to a private address', async () => {
      const { id } = await createEndpoint();
      const path = `${endpointsPath()}/${id}`;
      await owner.call('patch', path, { url: 'http://10.0.0.1' }).expect(400);
      await owner
        .call('patch', path, { url: 'https://example.org' })
        .expect(200);
    });

    describe('secret rotation', () => {
      const rotate = (id: string, body: object = {}) =>
        owner.call('post', `${endpointsPath()}/${id}/rotate-secret`, body);
      const secretsOf = (endpointId: string) =>
        prisma.endpointSecret.findMany({
          where: { projectId, endpointId },
          orderBy: { id: 'asc' },
        });
      const hoursLeft = (date: Date | null) =>
        date && Math.abs(Math.round((date.getTime() - Date.now()) / 3_600_000));

      it('returns a new secret and keeps the old one for a day', async () => {
        const { id, secret } = await createEndpoint();
        const { body } = await rotate(id).expect(200);
        const rotated = body as { secret: string };
        expect(rotated.secret).toMatch(/^whsec_[\w-]{43}$/);
        expect(rotated.secret).not.toBe(secret);
        const rows = await secretsOf(id);
        expect(rows.map(({ expiresAt }) => hoursLeft(expiresAt))).toEqual([
          24,
          null,
        ]);
        const audit = await prisma.auditLog.findFirstOrThrow({
          where: { projectId, action: 'endpoint.secret_rotated' },
        });
        expect(JSON.stringify(audit)).not.toContain('whsec_');
      });

      it('shows until when an old secret works, but never the secret', async () => {
        const { id, secret } = await createEndpoint();
        const path = `${endpointsPath()}/${id}`;
        await owner.call('post', `${path}/rotate-secret`, {}).expect(200);
        const { body, text } = await owner.call('get', path).expect(200);
        const date = expect.any(String) as string;
        expect((body as { secrets: unknown }).secrets).toEqual([
          { createdAt: date, expiresAt: null },
          { createdAt: date, expiresAt: date },
        ]);
        expect(text).not.toContain(secret);

        const now = { overlapHours: 0 };
        await owner.call('post', `${path}/rotate-secret`, now).expect(200);
        const after = await owner.call('get', path).expect(200);
        expect((after.body as { secrets: unknown[] }).secrets).toHaveLength(1);
      });

      it('ends every old secret at once with overlapHours 0', async () => {
        const { id } = await createEndpoint();
        await rotate(id, { overlapHours: 100 }).expect(200);
        await rotate(id, { overlapHours: 0 }).expect(200);
        const rows = await secretsOf(id);
        expect(rows.map(({ expiresAt }) => hoursLeft(expiresAt))).toEqual([
          0,
          0,
          null,
        ]);
      });

      it('never extends a secret that was about to end', async () => {
        const { id } = await createEndpoint();
        await rotate(id, { overlapHours: 1 }).expect(200);
        await rotate(id, { overlapHours: 100 }).expect(200);
        const rows = await secretsOf(id);
        expect(rows.map(({ expiresAt }) => hoursLeft(expiresAt))).toEqual([
          1,
          100,
          null,
        ]);
      });

      it('allows five valid secrets at most, also when rotations race', async () => {
        const { id } = await createEndpoint();
        const responses = await Promise.all(
          Array.from({ length: 8 }, () => rotate(id)),
        );
        const count = (code: number) =>
          responses.filter(({ status }) => status === code).length;
        expect([count(200), count(409)]).toEqual([4, 4]);
        expect(await secretsOf(id)).toHaveLength(5);
        await rotate(id, { overlapHours: 0 }).expect(200);
      });

      it('needs the developer role and an existing endpoint', async () => {
        const { id } = await createEndpoint();
        const viewer = await owner.addMember(organizationId, 'viewer');
        const path = `${endpointsPath()}/${id}`;
        await viewer.call('post', `${path}/rotate-secret`, {}).expect(403);
        await rotate(id, { overlapHours: 169 }).expect(400);
        await owner.call('delete', path).expect(204);
        await rotate(id).expect(404);
      });
    });

    it('needs the developer role to change, and viewer to read', async () => {
      const viewer = await owner.addMember(organizationId, 'viewer');
      const developer = await owner.addMember(organizationId, 'developer');
      const body = { url: 'https://example.com', subscribedEvents: ['*'] };
      await viewer.call('get', endpointsPath()).expect(200);
      await viewer.call('post', endpointsPath(), body).expect(403);
      await developer.call('post', endpointsPath(), body).expect(201);
    });

    it('holds the endpoint limit when creations race', async () => {
      await prisma.endpoint.createMany({
        data: Array.from({ length: 48 }, () => ({
          projectId,
          url: 'https://example.com',
          subscribedEvents: ['*'],
        })),
      });
      const responses = await Promise.all(
        Array.from({ length: 6 }, () =>
          owner.call('post', endpointsPath(), {
            url: 'https://example.com',
            subscribedEvents: ['*'],
          }),
        ),
      );
      const created = responses.filter(({ status }) => status === 201);
      const refused = responses.filter(({ status }) => status === 409);
      expect([created.length, refused.length]).toEqual([2, 4]);
    });

    it('cannot be reached through another project', async () => {
      const { id } = await createEndpoint();
      const other = await owner.createProject(organizationId, 'elsewhere');
      const path = `/v1/projects/${other}/endpoints/${id}`;
      await owner.call('get', path).expect(404);
      await owner.call('patch', path, { enabled: false }).expect(404);
      await owner.call('delete', path).expect(404);
    });
  });

  describe('accepting events', () => {
    it('saves a delivery and an outbox row for each subscribed endpoint', async () => {
      const all = await createEndpoint();
      const matching = await createEndpoint({
        subscribedEvents: ['order.created', 'order.paid'],
      });
      await createEndpoint({ subscribedEvents: ['order.paid'] });
      await createEndpoint({ enabled: false });
      const deleted = await createEndpoint();
      await owner
        .call('delete', `${endpointsPath()}/${deleted.id}`)
        .expect(204);

      const eventId = idOf(await send(event()).expect(202));
      const deliveries = await prisma.eventDelivery.findMany({
        where: { projectId, eventId },
        include: { outboxEvents: true },
      });
      expect(deliveries.map(({ endpointId }) => endpointId).sort()).toEqual(
        [all.id, matching.id].sort(),
      );
      for (const { status, outboxEvents } of deliveries) {
        expect(status).toBe('pending');
        expect(outboxEvents).toHaveLength(1);
        expect(outboxEvents[0]?.publishedAt).toBeNull();
      }
    });

    it('returns exactly the data that was sent', async () => {
      const data = '{"b":1.10,  "a":12345678901234567890, "é":"\\u00e9"}';
      const eventId = idOf(
        await send(`{"eventType":"x", "data": ${data}}`).expect(202),
      );
      const path = `/v1/projects/${projectId}/events/${eventId}`;
      const { text, body } = await owner.call('get', path).expect(200);
      expect(text).toContain(`"data":${data}`);
      expect(body).toMatchObject({ id: eventId, eventType: 'x' });
    });

    it.each([
      ['no body', ''],
      ['broken JSON', '{'],
      ['no data', '{"eventType":"x"}'],
      ['data that is not an object', '{"eventType":"x","data":[1]}'],
      ['a bad event type', '{"eventType":"a b","data":{}}'],
      ['an unknown field', '{"eventType":"x","data":{},"extra":1}'],
      ['a NUL character', '{"eventType":"x","data":{"a":"\\u0000"}}'],
      ['a broken escape', '{"eventType":"x","data":{"a":"\\ud800"}}'],
      [
        'extreme nesting',
        `{"eventType":"x","data":{"a":${'['.repeat(1e5)}${']'.repeat(1e5)}}}`,
      ],
      [
        'invalid UTF-8',
        Buffer.concat([
          Buffer.from('{"eventType":"x","data":{"a":"'),
          Buffer.from([0xff]),
          Buffer.from('"}}'),
        ]),
      ],
    ])('rejects %s with 400 and saves nothing', async (_, body) => {
      await send(body, { 'Idempotency-Key': 'k' }).expect(400);
      expect(await counts()).toMatchObject({ events: 0, keys: 0 });
    });

    it('accepts data up to the size limit and rejects more with 413', async () => {
      await send(event({ a: 'x'.repeat(262_000) })).expect(202);
      await send(event({ a: 'x'.repeat(262_144) })).expect(413);
    });

    it('needs an API key, and uses the key’s own project', async () => {
      await send(event(), {}, owner.token).expect(401);
      const other = await owner.createProject(organizationId, `o-${projects}`);
      const eventId = idOf(
        await send(event(), {}, await createKey(other)).expect(202),
      );
      await owner
        .call('get', `/v1/projects/${other}/events/${eventId}`)
        .expect(200);
      await owner
        .call('get', `/v1/projects/${projectId}/events/${eventId}`)
        .expect(404);
    });

    it('lists events by type, newest first, page by page', async () => {
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) ids.push(idOf(await send(event({ i }))));
      await send(event({}, 'other')).expect(202);

      const path = `/v1/projects/${projectId}/events?eventType=order.created&limit=2`;
      const first = (await owner.call('get', path).expect(200)).body as {
        data: { id: string }[];
        nextCursor: string;
      };
      const second = (
        await owner.call('get', `${path}&cursor=${first.nextCursor}`)
      ).body as typeof first;
      expect([...first.data, ...second.data].map(({ id }) => id)).toEqual(
        ids.reverse(),
      );
      expect(second.nextCursor).toBeNull();
    });
  });

  it('shows a delivery with its attempts, only in its own project', async () => {
    await createEndpoint();
    const eventId = idOf(await send(event()).expect(202));
    const { id } = await prisma.eventDelivery.findFirstOrThrow({
      where: { projectId, eventId },
    });
    await prisma.deliveryAttempt.create({
      data: {
        projectId,
        deliveryId: id,
        attemptNumber: 1,
        startedAt: new Date(),
        durationMs: 12,
        errorCode: 'timeout',
      },
    });
    const { body } = await owner
      .call('get', `/v1/projects/${projectId}/deliveries/${id}`)
      .expect(200);
    expect(body).toMatchObject({
      id,
      eventId,
      eventType: 'order.created',
      status: 'pending',
      attempts: [{ attemptNumber: 1, durationMs: 12, errorCode: 'timeout' }],
    });
    const { startedAt } = (body as { attempts: { startedAt: string }[] })
      .attempts[0]!;
    const inList = await owner.call(
      'get',
      `/v1/projects/${projectId}/deliveries`,
    );
    expect(inList.body).toMatchObject({
      data: [{ id, attemptTimes: [startedAt] }],
    });
    const inEvent = await owner.call(
      'get',
      `/v1/projects/${projectId}/events/${eventId}`,
    );
    expect(inEvent.body).toMatchObject({
      deliveries: [{ id, attemptTimes: [startedAt] }],
    });
    const other = await owner.createProject(organizationId, `d-${projects}`);
    await owner
      .call('get', `/v1/projects/${other}/deliveries/${id}`)
      .expect(404);
  });

  describe('idempotency', () => {
    const headers = { 'Idempotency-Key': 'order-1' };

    it('saves one event when the same request arrives many times at once', async () => {
      await createEndpoint();
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => send(event(), headers)),
      );
      expect(responses.map(({ status }) => status)).toEqual(Array(8).fill(202));
      expect(new Set(responses.map(idOf)).size).toBe(1);
      const replays = responses.filter((r) => r.get('Idempotency-Replayed'));
      expect(replays).toHaveLength(7);
      expect(await counts()).toEqual({
        events: 1,
        deliveries: 1,
        outbox: 1,
        keys: 1,
      });
    });

    it('rejects the same key with a different body', async () => {
      await send(event({ a: 1 }), headers).expect(202);
      await send(event({ a: 2 }), headers).expect(422);
      expect(await counts()).toMatchObject({ events: 1 });
    });

    it('keeps keys of different projects apart', async () => {
      const first = idOf(await send(event(), headers).expect(202));
      const other = await owner.createProject(organizationId, `k-${projects}`);
      const second = await send(event(), headers, await createKey(other));
      expect(second.status).toBe(202);
      expect(idOf(second)).not.toBe(first);
    });

    it('accepts an expired key as new', async () => {
      const first = idOf(await send(event(), headers).expect(202));
      await prisma.idempotencyKey.updateMany({
        where: { projectId },
        data: { expiresAt: new Date() },
      });
      const second = idOf(await send(event(), headers).expect(202));
      expect(second).not.toBe(first);
      expect(idOf(await send(event(), headers).expect(202))).toBe(second);
    });

    it('rejects a malformed key', async () => {
      await send(event(), { 'Idempotency-Key': 'a b' }).expect(400);
      await send(event(), { 'Idempotency-Key': 'x'.repeat(256) }).expect(400);
    });
  });
});
