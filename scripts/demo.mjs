// Sends one real webhook to a receiver on this computer. The receiver fails the
// first time, so you also see the retry. It checks the signature like a real one.
// Needs the API and the worker: pnpm dev. Each run leaves a demo account behind.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const API = process.env.HOOKFLOW_API ?? 'http://localhost:4000';

async function call(method, path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  }).catch(() => {
    throw new Error(`No API at ${API}. Start it with: pnpm dev`);
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${text}`);
  return JSON.parse(text);
}

/** What every receiver should do, on the raw body, before trusting a webhook. */
function isAuthentic(secret, headers, body) {
  const timestamp = headers['x-hookflow-timestamp'];
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest();
  return headers['x-hookflow-signature'].split(',').some((signature) => {
    const actual = Buffer.from(signature.replace('v1=', ''), 'hex');
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  });
}

let secret;
let requests = 0;
let webhookArrived;
const webhook = new Promise((resolve) => (webhookArrived = resolve));
const receiver = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString();
  const authentic = isAuthentic(secret, request.headers, body);
  if (++requests === 1) {
    console.log(
      '3. First attempt: the receiver answers 503. Retry in 5 to 8 s...',
    );
    return response.writeHead(503).end('busy');
  }
  response.writeHead(authentic ? 200 : 401).end(authentic ? 'thanks' : 'no');
  webhookArrived({ headers: request.headers, body, authentic });
});

try {
  receiver.listen(0, '127.0.0.1');
  await once(receiver, 'listening');
  const url = `http://127.0.0.1:${receiver.address().port}/webhooks`;

  const id = randomBytes(4).toString('hex');
  const { accessToken } = await call('POST', '/v1/auth/register', null, {
    email: `demo-${id}@example.com`,
    name: 'Demo',
    password: randomBytes(16).toString('hex'),
  });
  const organization = await call('POST', '/v1/organizations', accessToken, {
    name: 'Demo',
    slug: `demo-${id}`,
  });
  const project = await call(
    'POST',
    `/v1/organizations/${organization.id}/projects`,
    accessToken,
    { name: 'Shop', slug: 'shop' },
  );
  const path = `/v1/projects/${project.id}`;
  const { key } = await call('POST', `${path}/api-keys`, accessToken, {
    name: 'Demo',
  });
  ({ secret } = await call('POST', `${path}/endpoints`, accessToken, {
    url,
    subscribedEvents: ['order.created'],
  }));
  console.log(`1. Endpoint registered: ${url}`);

  const started = performance.now();
  const { eventId } = await call('POST', '/v1/events', key, {
    eventType: 'order.created',
    data: { orderId: 'ord_123', total: 49.9 },
  });
  console.log(`2. Event accepted:      ${eventId}`);

  const timeout = sleep(20_000, null, { ref: false });
  const result = await Promise.race([webhook, timeout]);
  if (!result)
    throw new Error('No webhook after 20 seconds. Is the worker up?');
  const ms = Math.round(performance.now() - started);
  console.log(`4. Webhook received after ${ms} ms:\n`);
  for (const [name, value] of Object.entries(result.headers)) {
    if (name.startsWith('x-hookflow')) console.log(`   ${name}: ${value}`);
  }
  console.log(`\n   ${result.body}\n`);
  console.log(`5. Signature: ${result.authentic ? 'valid' : 'INVALID'}`);

  const event = await call('GET', `${path}/events/${eventId}`, accessToken);
  const deliveryPath = `${path}/deliveries/${event.deliveries[0].id}`;
  let delivery;
  for (let i = 0; i < 50; i++) {
    delivery = await call('GET', deliveryPath, accessToken);
    if (delivery.finishedAt) break;
    await sleep(100);
  }
  console.log(`6. HookFlow recorded: ${delivery.status}`, delivery.attempts);
  if (!result.authentic || delivery.status !== 'succeeded')
    process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  receiver.close();
  receiver.closeAllConnections();
}
