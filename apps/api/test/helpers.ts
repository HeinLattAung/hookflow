import { randomUUID } from 'node:crypto';
import type { MemberRole } from '@hookflow/database';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { RateLimiter } from '../src/rate-limit/rate-limiter.js';
import { APP_OPTIONS, setupApp } from '../src/setup-app.js';

export const PASSWORD = 'correct horse battery staple';

/** Without rate limits by default: all tests come from the same address. */
export async function createApp({ rateLimits = false } = {}): Promise<
  INestApplication<App>
> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (!rateLimits) {
    builder.overrideProvider(RateLimiter).useValue({ take: () => undefined });
  }
  const module = await builder.compile();
  const app = module.createNestApplication<NestExpressApplication>(APP_OPTIONS);
  setupApp(app);
  await app.init();
  return app;
}

type Method = 'get' | 'post' | 'patch' | 'delete';

/** A signed-in user with shortcuts for calling the API. */
export class TestUser {
  private constructor(
    private readonly app: INestApplication<App>,
    readonly email: string,
    readonly token: string,
    readonly cookie: string,
    public id: string,
  ) {}

  static async register(app: INestApplication<App>): Promise<TestUser> {
    const email = `${randomUUID()}@example.com`;
    const response = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ email, name: 'Test', password: PASSWORD })
      .expect(201);
    const { accessToken } = response.body as { accessToken: string };
    const user = new TestUser(app, email, accessToken, cookieOf(response), '');
    const me = await user.call('get', '/v1/me').expect(200);
    user.id = (me.body as { id: string }).id;
    return user;
  }

  call(method: Method, path: string, body?: object) {
    const call = request(this.app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${this.token}`);
    return body ? call.send(body) : call;
  }

  async createOrganization(): Promise<string> {
    const response = await this.call('post', '/v1/organizations', {
      name: 'Test',
      slug: randomUUID(),
    }).expect(201);
    return (response.body as { id: string }).id;
  }

  async createProject(organizationId: string, slug = 'main'): Promise<string> {
    const path = `/v1/organizations/${organizationId}/projects`;
    const response = await this.call('post', path, {
      name: 'Test',
      slug,
    }).expect(201);
    return (response.body as { id: string }).id;
  }

  async addMember(organizationId: string, role: MemberRole): Promise<TestUser> {
    const member = await TestUser.register(this.app);
    await this.call('post', `/v1/organizations/${organizationId}/members`, {
      email: member.email,
      role,
    }).expect(201);
    return member;
  }
}

/** The refresh token cookie as `name=value`. */
export function cookieOf(response: request.Response): string {
  const [cookie] = response.get('Set-Cookie') ?? [];
  if (!cookie) throw new Error('No cookie was set');
  return cookie.split(';')[0] ?? '';
}
