import { once } from 'node:events';
import { type ClientRequest, createServer, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { MetricsService } from '../src/metrics/metrics.service.js';
import { createApp, TestUser } from './helpers.js';

describe('metrics (e2e)', () => {
  let app: INestApplication<App>;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => app.close());

  async function counts() {
    const text = await app.get(MetricsService).registry.metrics();
    const pattern =
      /^hookflow_http_request_duration_seconds_count\{(.*)\} (\d+)/;
    return Object.fromEntries(
      text.split('\n').flatMap((line) => {
        const [, labels, count] = pattern.exec(line) ?? [];
        return labels ? [[labels, Number(count)]] : [];
      }),
    ) as Record<string, number>;
  }

  it('groups requests by route, never by ID or by what a client invents', async () => {
    const user = await TestUser.register(app);
    const organizationId = await user.createOrganization();
    for (const slug of ['one', 'two']) {
      const id = await user.createProject(organizationId, slug);
      await user.call('get', `/v1/projects/${id}`).expect(200);
    }
    const server = app.getHttpServer();
    await request(server).get('/v1/projects/x').expect(401);
    await request(server).get('/no/such/page').expect(404);
    await request(server).get('/another').expect(404);
    await request(server).propfind('/health').expect(404);

    const result = await counts();
    expect(result).toMatchObject({
      'method="GET",route="/v1/projects/:projectId",status="200"': 2,
      'method="GET",route="/v1/projects/:projectId",status="401"': 1,
      'method="none",route="none",status="404"': 3,
    });
  });

  it('measures seconds, and marks clients that hang up', async () => {
    const metrics = new MetricsService();
    // Hangs up 100 ms after the request arrived. Counted from the client's
    // start, a slow connection would make the measured time shorter.
    const server = createServer((req, res) =>
      metrics.measure(req as never, res as never, () => {
        setTimeout(() => client.destroy(), 100);
      }),
    ).listen(0, '127.0.0.1');
    let client: ClientRequest;
    try {
      await once(server, 'listening');
      const { port } = server.address() as AddressInfo;
      client = get({ host: '127.0.0.1', port });
      client.once('error', () => undefined);
      await vi.waitFor(async () => {
        const text = await metrics.registry.metrics();
        const sum = /_sum\{.*status="aborted"\} (\S+)/.exec(text)?.[1];
        expect(Number(sum)).toBeGreaterThan(0.05);
        expect(Number(sum)).toBeLessThan(5);
      });
    } finally {
      server.close();
    }
  });

  it('does not serve the metrics on the public port', () =>
    request(app.getHttpServer()).get('/metrics').expect(404));
});
