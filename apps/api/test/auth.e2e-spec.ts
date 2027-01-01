import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { cookieOf, createApp, PASSWORD, TestUser } from './helpers.js';

describe('authentication (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => app.close());

  const post = (path: string, body?: object) =>
    request(app.getHttpServer()).post(`/v1/auth/${path}`).send(body);
  const refresh = (cookie: string) => post('refresh').set('Cookie', cookie);
  const me = (token: string) =>
    request(app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', `Bearer ${token}`);

  describe('registration and login', () => {
    it('stores the password as an argon2id hash and never returns it', async () => {
      const user = await TestUser.register(app);
      const { body } = await user.call('get', '/v1/me').expect(200);
      expect(Object.keys(body as object).sort()).toEqual([
        'createdAt',
        'email',
        'id',
        'name',
      ]);
      const row = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(row.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    });

    it('rejects a registered email in any case', async () => {
      const { email } = await TestUser.register(app);
      await post('register', {
        email: email.toUpperCase(),
        name: 'Copy',
        password: PASSWORD,
      }).expect(409);
    });

    it.each([
      { email: 'not-an-email', name: 'A', password: PASSWORD },
      { email: 'a@example.com', name: 'A', password: 'short' },
      { email: 'a@example.com', name: 'A', password: 'x'.repeat(129) },
      { email: 'a@example.com', name: 'A', password: PASSWORD, admin: true },
      undefined,
    ])('rejects invalid registration %#', async (body) => {
      await post('register', body).expect(400);
    });

    it('logs in, and answers the same for a wrong password and an unknown email', async () => {
      const { email } = await TestUser.register(app);
      await post('login', { email, password: PASSWORD }).expect(200);
      const wrong = await post('login', { email, password: 'wrong' });
      const unknown = await post('login', {
        email: 'nobody@example.com',
        password: 'wrong',
      });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(unknown.body).toEqual(wrong.body);
    });

    it('sets a cookie that scripts and other sites cannot use', async () => {
      const { email } = await TestUser.register(app);
      const response = await post('login', { email, password: PASSWORD });
      const [cookie] = response.get('Set-Cookie') ?? [];
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
      expect(cookie).toMatch(/Path=\/v1\/auth/);
      expect(JSON.stringify(response.body)).not.toContain(
        cookieOf(response).split('=')[1],
      );
    });
  });

  describe('access tokens', () => {
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');

    it('rejects missing, unsigned, expired and foreign tokens', async () => {
      const user = await TestUser.register(app);
      const claims = { sub: user.id, iss: 'hookflow', exp: 9_999_999_999 };
      const unsigned = `${encode({ alg: 'none', typ: 'JWT' })}.${encode(claims)}.`;
      const jwt = app.get(JwtService, { strict: false });
      const expired = await jwt.signAsync(
        { sub: user.id },
        { expiresIn: '-1s' },
      );
      const wrongSecret = await jwt.signAsync(
        { sub: user.id },
        { secret: 'x'.repeat(36) },
      );
      const wrongIssuer = await jwt.signAsync(
        { sub: user.id },
        { issuer: 'other' },
      );

      await me(user.token).expect(200);
      for (const token of [unsigned, expired, wrongSecret, wrongIssuer, 'x']) {
        await me(token).expect(401);
      }
      await request(app.getHttpServer()).get('/v1/me').expect(401);
    });
  });

  describe('refresh tokens', () => {
    const tokensOf = (user: TestUser) =>
      prisma.refreshToken.findMany({ where: { userId: user.id } });
    /** Moves use into the past, beyond the grace period for lost races. */
    const ageUse = (user: TestUser) =>
      prisma.refreshToken.updateMany({
        where: { userId: user.id, usedAt: { not: null } },
        data: { usedAt: new Date(Date.now() - 60_000) },
      });

    it('rotates the token without extending the session', async () => {
      const user = await TestUser.register(app);
      const response = await refresh(user.cookie).expect(200);
      expect(cookieOf(response)).not.toBe(user.cookie);
      await me((response.body as { accessToken: string }).accessToken).expect(
        200,
      );
      const [first, second] = await tokensOf(user);
      expect(second?.expiresAt).toEqual(first?.expiresAt);
    });

    it('ends the whole session when a spent token is reused', async () => {
      const user = await TestUser.register(app);
      const stolen = user.cookie;
      const current = cookieOf(await refresh(stolen).expect(200));
      await ageUse(user);

      await refresh(stolen).expect(401);
      await refresh(current).expect(401);
    });

    it('answers again when the browser never received the answer', async () => {
      const user = await TestUser.register(app);
      await refresh(user.cookie).expect(200); // lost: the page was left
      await refresh(user.cookie).expect(200); // lost again
      const received = cookieOf(await refresh(user.cookie).expect(200));
      await ageUse(user);
      await refresh(received).expect(200);
    });

    it('does not answer again once an answer was used', async () => {
      const user = await TestUser.register(app);
      const received = cookieOf(await refresh(user.cookie).expect(200));
      const current = cookieOf(await refresh(received).expect(200));
      await refresh(user.cookie).expect(401);
      await refresh(current).expect(200);
    });

    it('ends the session when two answers to one token are used', async () => {
      const user = await TestUser.register(app);
      const received = cookieOf(await refresh(user.cookie).expect(200));
      const copied = cookieOf(await refresh(user.cookie).expect(200));
      const current = cookieOf(await refresh(received).expect(200));
      await refresh(copied).expect(401);
      await refresh(current).expect(401);
    });

    it('keeps the session when two tabs refresh at once', async () => {
      const user = await TestUser.register(app);
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => refresh(user.cookie)),
      );
      expect(responses.map(({ status }) => status)).toEqual(Array(5).fill(200));
      // The browser keeps one of the answers.
      await refresh(cookieOf(responses[2]!)).expect(200);
    });

    it('leaves no usable token when logout races a refresh', async () => {
      const user = await TestUser.register(app);
      await Promise.all([
        refresh(user.cookie),
        post('logout').set('Cookie', user.cookie).expect(204),
      ]);
      const usable = (await tokensOf(user)).filter(
        (token) => !token.revokedAt && !token.usedAt,
      );
      expect(usable).toHaveLength(0);
    });

    it('rejects expired, unknown and missing tokens', async () => {
      const user = await TestUser.register(app);
      await prisma.refreshToken.updateMany({
        where: { userId: user.id },
        data: { expiresAt: new Date() },
      });
      await refresh(user.cookie).expect(401);
      await refresh('hookflow_refresh=unknown').expect(401);
      await post('refresh').expect(401);
    });

    it('does not end the user’s other sessions on logout', async () => {
      const user = await TestUser.register(app);
      const other = await post('login', {
        email: user.email,
        password: PASSWORD,
      });
      await post('logout').set('Cookie', user.cookie).expect(204);
      await refresh(user.cookie).expect(401);
      await refresh(cookieOf(other)).expect(200);
    });
  });
});
