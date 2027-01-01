import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createApp } from './helpers.js';

describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => app.close());

  it('GET /health responds with security headers', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('GET /health/ready reaches PostgreSQL', () =>
    request(app.getHttpServer())
      .get('/health/ready')
      .expect(200, { status: 'ok' }));

  it('lets the browser remember what it may ask for', async () => {
    const response = await request(app.getHttpServer())
      .options('/v1/me')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'GET')
      .expect(204);
    expect(response.headers['access-control-max-age']).toBe('7200');
  });

  it('allows only the dashboard origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://evil.example');
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
  });
});
