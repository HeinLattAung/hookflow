import { once } from 'node:events';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { HookFlow, HookFlowError } from './client.js';

type Answer = [status: number, body: string, headers?: object] | 'hang';

describe('HookFlow client', () => {
  let answers: Answer[];
  let requests: { headers: IncomingHttpHeaders; body: string; url?: string }[];
  let hookflow: HookFlow;
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      requests.push({ headers: request.headers, body, url: request.url });
      const answer = answers.shift() ?? 'hang';
      if (answer === 'hang') return;
      response.writeHead(answer[0], { ...answer[2] }).end(answer[1]);
    });
  });

  beforeAll(async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    hookflow = new HookFlow({
      apiKey: 'hf_live_test',
      baseUrl: `http://127.0.0.1:${port}`,
      timeoutMs: 200,
      maxRetries: 2,
    });
  });
  beforeEach(() => {
    answers = [];
    requests = [];
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  const accepted: Answer = [202, '{"eventId":"e1","status":"accepted"}'];
  const event = { eventType: 'order.created', data: { id: 1 } };

  it('sends an event', async () => {
    answers = [accepted];
    expect(await hookflow.sendEvent(event)).toEqual({
      eventId: 'e1',
      duplicate: false,
    });
    expect(requests[0]).toMatchObject({
      url: '/v1/events',
      headers: {
        authorization: 'Bearer hf_live_test',
        'content-type': 'application/json',
      },
    });
    expect(JSON.parse(requests[0]!.body)).toEqual(event);
  });

  it('retries with the same idempotency key', async () => {
    answers = [[503, 'busy'], 'hang', accepted];
    await hookflow.sendEvent(event);
    const keys = requests.map(({ headers }) => headers['idempotency-key']);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBeTruthy();
  });

  it('uses a new key for each event, or the one it was given', async () => {
    answers = [
      accepted,
      accepted,
      [202, '{"eventId":"e1"}', { 'Idempotency-Replayed': 'true' }],
    ];
    await hookflow.sendEvent(event);
    await hookflow.sendEvent(event);
    const sent = await hookflow.sendEvent({ ...event, idempotencyKey: 'o-1' });
    expect(sent.duplicate).toBe(true);
    const keys = requests.map(({ headers }) => headers['idempotency-key']);
    expect(keys[0]).not.toBe(keys[1]);
    expect(keys[2]).toBe('o-1');
  });

  it('waits as long as a 429 asks', async () => {
    answers = [[429, '{}', { 'Retry-After': '1' }], accepted];
    const start = Date.now();
    await hookflow.sendEvent(event);
    expect(Date.now() - start).toBeGreaterThanOrEqual(990);
  });

  it('does not retry a request that is wrong', async () => {
    answers = [[422, '{"message":"This idempotency key was used"}']];
    const error = await hookflow.sendEvent(event).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HookFlowError);
    expect(error).toMatchObject({
      status: 422,
      message: 'This idempotency key was used',
    });
    expect(requests).toHaveLength(1);
  });

  it('gives up after the last retry', async () => {
    answers = [[500, 'x'], [502, 'x'], [503, 'x'], accepted];
    await expect(hookflow.sendEvent(event)).rejects.toMatchObject({
      status: 503,
    });
    expect(requests).toHaveLength(3);

    await expect(
      hookflow.sendEvent(event).then(() => hookflow.sendEvent(event)),
    ).rejects.toMatchObject({
      status: undefined,
      message: 'HookFlow did not answer',
    });
  });
});
