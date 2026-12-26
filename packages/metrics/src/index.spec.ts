import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry, Gauge, type Registry, serveMetrics } from './index.js';

describe('serveMetrics', () => {
  let server: Server;
  afterEach(() => server.close());

  async function start(registry: Registry) {
    server = await serveMetrics(registry, { host: '127.0.0.1', port: 0 });
    const { port } = server.address() as AddressInfo;
    return (path: string, init?: RequestInit) =>
      fetch(`http://127.0.0.1:${port}${path}`, init);
  }

  it('serves only GET /metrics', async () => {
    const get = await start(createRegistry());
    const response = await get('/metrics');
    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(await response.text()).toContain('process_cpu_seconds_total');
    expect((await get('/')).status).toBe(404);
    expect((await get('/metrics', { method: 'POST' })).status).toBe(404);
  });

  it('answers 500 without details if a metric cannot be read', async () => {
    const registry = createRegistry();
    new Gauge({
      name: 'broken',
      help: 'x',
      registers: [registry],
      collect: () => Promise.reject(new Error('password=1')),
    });
    const get = await start(registry);
    const response = await get('/metrics');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('');
  });

  it('refuses to start on a port that is taken', async () => {
    await start(createRegistry());
    const { port } = server.address() as AddressInfo;
    await expect(
      serveMetrics(createRegistry(), { host: '127.0.0.1', port }),
    ).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
});
