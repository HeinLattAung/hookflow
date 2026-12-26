# HookFlow SDK for Node.js

Needs Node.js 24 or newer and has no dependencies. It is not on npm yet; inside this repository, use it as `@hookflow/sdk`.

## Send an event

```ts
import { HookFlow } from '@hookflow/sdk';

const hookflow = new HookFlow({ apiKey: process.env.HOOKFLOW_API_KEY! });

const { eventId } = await hookflow.sendEvent({
  eventType: 'order.created',
  data: { orderId: 'ord_123', total: 49.9 },
  idempotencyKey: 'ord_123-created',
});
```

It tries again after network errors, 429 and 5xx answers. The idempotency key makes that safe: the event is saved once. Without a key of your own, the SDK creates one for each call.

A failure throws a `HookFlowError` with the HTTP `status`.

## Receive a webhook

```ts
import express from 'express';
import { verifyWebhook } from '@hookflow/sdk';

const app = express();

// The raw body: a parsed one cannot be verified.
app.post('/webhooks', express.raw({ type: '*/*' }), (request, response) => {
  let event;
  try {
    event = verifyWebhook({
      body: request.body,
      headers: request.headers,
      secret: process.env.HOOKFLOW_SECRET!,
    });
  } catch {
    return response.sendStatus(400);
  }
  // Answer quickly, and ignore an event.id you have already handled.
  response.sendStatus(200);
});
```

`verifyWebhook` checks the signature in constant time and refuses webhooks more than five minutes old. It also works while the signing secret is being rotated.
