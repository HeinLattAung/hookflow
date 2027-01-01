import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { LIMITS, RateLimiter } from '../src/rate-limit/rate-limiter.js';
import { createApp, PASSWORD, TestUser } from './helpers.js';

// Before AppModule reads the environment. Database 13 belongs to this file, and
// one trusted proxy lets each test choose its client address.
const redisUrl = vi.hoisted(() => {
  process.env.TRUST_PROXY_HOPS = '1';
  return (process.env.REDIS_URL = 'redis://localhost:6379/13');
});

describe('rate limits (e2e)', () => {
  let app: INestApplication<App>;
  let limiter: RateLimiter;
  const redis = new Redis(redisUrl);

  beforeAll(async () => {
    await redis.flushdb();
    app = await createApp({ rateLimits: true });
    limiter = app.get(RateLimiter);
    await vi.waitFor(() => expect(connection().status).toBe('ready'));
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await redis.flushdb();
  });
  afterAll(async () => {
    await app.close();
    redis.disconnect();
  });

  const connection = () => (limiter as unknown as { redis: Redis }).redis;
  const login = (ip: string, email: string, password = 'wrong password') =>
    request(app.getHttpServer())
      .post('/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email, password });

  /** Uses up part of a limit without making that many requests. */
  async function use(name: keyof typeof LIMITS, id: string, count: number) {
    const response = { setHeader: vi.fn() } as never;
    for (let i = 0; i < count; i++) await limiter.take(response, name, id);
  }

  it('stops password guessing, but not for other addresses', async () => {
    const { email } = await TestUser.register(app);
    for (let i = 0; i < LIMITS.loginPair.count; i++) {
      await login('203.0.113.1', email).expect(401);
    }
    const blocked = await login('203.0.113.1', email, PASSWORD).expect(429);
    const wait = Number(blocked.get('Retry-After'));
    expect(wait).toBeGreaterThan(60);
    expect(wait).toBeLessThanOrEqual(90); // one more guess each 90 seconds
    await login('203.0.113.2', email, PASSWORD).expect(200);
  });

  it('stops one address that tries many accounts', async () => {
    await use('loginAddress', '203.0.113.3', LIMITS.loginAddress.count - 1);
    await login('203.0.113.3', 'a@example.com').expect(401);
    await login('203.0.113.3', 'b@example.com').expect(429);
  });

  it('stops many addresses that try one account', async () => {
    for (let i = 0; i < LIMITS.loginAccount.count; i++) {
      // Nine tries per address stay below the limit of one address.
      await login(`203.0.113.${10 + Math.floor(i / 9)}`, 'c@example.com');
    }
    await login('203.0.113.99', 'c@example.com').expect(429);
  });

  it('ignores addresses that the client made up', async () => {
    const forged = (i: number) => `198.51.100.${i}, 203.0.113.5`;
    for (let i = 0; i < LIMITS.loginPair.count; i++) {
      await login(forged(i), 'd@example.com').expect(401);
    }
    await login(forged(200), 'd@example.com').expect(429);
  });

  it('limits registration', async () => {
    await use('register', '203.0.113.6', LIMITS.register.count);
    await request(app.getHttpServer())
      .post('/v1/auth/register')
      .set('X-Forwarded-For', '203.0.113.6')
      .send({ email: 'e@example.com', name: 'E', password: PASSWORD })
      .expect(429);
  });

  it('limits events by project, not by key, and users separately', async () => {
    const owner = await TestUser.register(app);
    const organizationId = await owner.createOrganization();
    const project = await owner.createProject(organizationId);
    const other = await owner.createProject(organizationId, 'other');
    const send = async (projectId: string) => {
      const { body } = await owner
        .call('post', `/v1/projects/${projectId}/api-keys`, { name: 'Test' })
        .expect(201);
      return request(app.getHttpServer())
        .post('/v1/events')
        .set('Authorization', `Bearer ${(body as { key: string }).key}`)
        .send({ eventType: 'x', data: {} });
    };
    // Filled at once, since it refills 100 times a second.
    await redis.set(
      `ratelimit:events:${project}`,
      Date.now() + LIMITS.events.seconds * 1000 + 60_000,
    );
    expect((await send(project)).status).toBe(429);
    expect((await send(other)).status).toBe(202);

    await redis.set(`ratelimit:user:${owner.id}`, Date.now() + 80_000);
    await owner.call('get', '/v1/me').expect(429);
  });

  it('stops an address that tries wrong API keys', async () => {
    const owner = await TestUser.register(app);
    const project = await owner.createProject(await owner.createOrganization());
    const path = `/v1/projects/${project}/api-keys`;
    const create = async () => {
      const { body } = await owner.call('post', path, { name: 'Test' });
      return body as { id: string; key: string };
    };
    const check = (ip: string, key: string) =>
      request(app.getHttpServer())
        .get('/v1/api-key')
        .set('X-Forwarded-For', ip)
        .set('Authorization', `Bearer ${key}`);
    const [known, unknown] = [await create(), await create()];
    await check('203.0.113.8', known.key).expect(200);

    const lookup = vi.spyOn(app.get(PrismaService).apiKey, 'findUnique');
    const results = await Promise.all(
      Array.from({ length: LIMITS.unknownKey.count + 20 }, (_, i) =>
        check('203.0.113.8', `hf_live_wrong${i}`),
      ),
    );
    const refused = results.filter(({ status }) => status === 429);
    // One allowance went to the known key. A few refill while this runs.
    expect(refused.length).toBeGreaterThanOrEqual(15);
    expect(refused[0]!.get('Retry-After')).toBe('1');
    expect(results.length - refused.length).toBe(lookup.mock.calls.length);

    // A key that has worked before still works, from the same address too.
    for (let i = 0; i < 5; i++) {
      await check('203.0.113.8', known.key).expect(200);
    }
    await use('unknownKey', '203.0.113.9', LIMITS.unknownKey.count);
    await check('203.0.113.9', unknown.key).expect(429);
    await check('203.0.113.10', unknown.key).expect(200);

    // Revoking works at once, and then the key is unknown again.
    await owner.call('delete', `${path}/${known.id}`).expect(204);
    await use('unknownKey', '203.0.113.11', LIMITS.unknownKey.count);
    await check('203.0.113.11', known.key).expect(401);
    await check('203.0.113.11', known.key).expect(429);
  });

  it('allows exactly the limit when requests race, then refills', async () => {
    const id = randomUUID();
    const results = await Promise.allSettled(
      Array.from({ length: 60 }, () => use('register', id, 1)),
    );
    const passed = results.filter(({ status }) => status === 'fulfilled');
    expect(passed).toHaveLength(LIMITS.register.count);

    // One refill later (an hour divided by 20), one more fits.
    const key = `ratelimit:register:${id}`;
    await redis.set(key, Number(await redis.get(key)) - 180_000, 'KEEPTTL');
    await use('register', id, 1);
    await expect(use('register', id, 1)).rejects.toThrow('Too many requests');
  });

  it('stores no email addresses, and lets every key expire', async () => {
    await login('203.0.113.7', 'private@example.com').expect(401);
    const keys = await redis.keys('*');
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.join()).not.toContain('private');
    for (const key of keys) expect(await redis.pttl(key)).toBeGreaterThan(0);
  });

  it('still limits when Redis is down', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(connection(), 'eval').mockRejectedValue(new Error('down'));
    for (let i = 0; i < LIMITS.loginPair.count; i++) {
      await login('203.0.113.8', 'f@example.com').expect(401);
    }
    await login('203.0.113.8', 'f@example.com').expect(429);
    await login('203.0.113.9', 'f@example.com').expect(401);
  });
});
