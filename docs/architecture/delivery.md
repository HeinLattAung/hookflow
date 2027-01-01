# Delivery

The worker takes jobs from the queue, sends each webhook and saves the result.

```mermaid
sequenceDiagram
  participant R as Redis (BullMQ)
  participant W as Worker
  participant P as PostgreSQL
  participant E as Customer's endpoint
  R->>W: job with a delivery ID
  W->>P: claim: pending to processing, with a 60 second lease
  W->>E: signed POST, 10 seconds at most
  E-->>W: status and body
  W->>P: save the attempt and the new status (one transaction)
```

## What is sent

```http
POST /webhooks
Content-Type: application/json
X-HookFlow-Event-Id: 01a2af...
X-HookFlow-Event-Type: order.created
X-HookFlow-Timestamp: 1798248044
X-HookFlow-Signature: v1=811562...

{"id":"01a2af...","eventType":"order.created","createdAt":"...","data":{...}}
```

`data` is the exact text the customer sent.

## Signature

`v1` is the hex HMAC-SHA256 of `timestamp.body`, with the whole signing secret (including `whsec_`) as the key. While a secret is being rotated, the header holds one signature per valid secret, separated by commas.

A receiver should:

1. Compute the signature over the raw body, before parsing it, and compare in constant time.
2. Refuse timestamps more than 5 minutes off. The timestamp is signed, so an old request cannot be sent again later.
3. Trust the body, not the event ID and type headers. Those two are not signed.
4. Remember event IDs and ignore repeats. Delivery is at least once.
5. Answer 2xx quickly and do slow work afterwards.

[`scripts/demo.mjs`](../../scripts/demo.mjs) contains a working receiver.

## Results

| What happened                                  | Attempt records   | Delivery status        |
| ---------------------------------------------- | ----------------- | ---------------------- |
| 2xx                                            | Status and body   | `succeeded`            |
| 408, 429 or 5xx                                | Status and body   | `pending`, then `dead` |
| Any other status, including redirects          | Status and body   | `dead`                 |
| No status within 10 seconds                    | `timeout`         | `pending`, then `dead` |
| Host name not found                            | `dns`             | `pending`, then `dead` |
| Connection refused or broken, or TLS failed    | `connection`      | `pending`, then `dead` |
| The address is private                         | `blocked_ip`      | `dead`                 |
| Endpoint or project deleted, endpoint disabled | Nothing, not sent | `canceled`             |

A temporary failure is retried up to four times; see [reliability](reliability.md).

The status line decides the result. If the body then stalls, a 2xx still counts: the receiver has accepted the event. The first 4 KB of the body are kept for debugging.

`GET /v1/projects/:projectId/deliveries/:deliveryId` shows a delivery and its attempts. In lists, `attemptTimes` has the start of each finished attempt.

## Slow endpoints

A worker has 50 places for attempts. At most 40 go to endpoints that are slow or not known yet, so an endpoint that answers quickly always finds a free one. Deliveries without a place wait and are not counted as attempted. [How the places are shared](../decisions/0007-places-for-slow-endpoints.md)

`pnpm test:slow` measures it with real processes: 30 endpoints that never answer and 600 deliveries for them, while two other customers each send 10 events a second. On 2026-12-31:

| Another customer's events         | Before   | Now   |
| --------------------------------- | -------- | ----- |
| Arrived within 25 seconds         | 0 of 250 | All   |
| Wait of 95%, endpoint known       | 28 s     | 0.5 s |
| Longest wait, endpoint known      | 30 s     | 0.5 s |
| Longest wait, endpoint never seen | 30 s     | 1.5 s |

## Duplicates and crashes

- **Duplicate jobs:** the claim is one conditional update, so only one worker gets the delivery.
- **A worker that stalls and wakes up late:** its result is saved only if its attempt number is still the current one.
- **PostgreSQL is down:** the job fails and BullMQ tries it again for about 17 minutes. Nothing was sent yet.
- **Normal shutdown:** the worker finishes its current attempts first.
- **The worker is killed:** another worker finds its deliveries and [sends them again](reliability.md#crash-recovery).

## Decisions

**Built by hand, not `@nestjs/webhooks`.** That module does signing, fan-out, retries and SSRF protection. It is a good choice for an app that needs webhooks, but here they are the product.

**`node:http`, not `fetch`.** The worker must [check the IP address](security.md#webhooks-to-private-networks-ssrf) of each new connection, which `fetch` allows only with an extra package. Connections are not reused for the same reason, at the cost of a new TLS handshake per webhook.

**Own header names.** The [Standard Webhooks](https://www.standardwebhooks.com) convention would let receivers use existing libraries. HookFlow keeps the headers from its original plan; the [Node.js SDK](../../packages/sdk/README.md) verifies them.

## Known gaps

- **A worker has to learn which endpoints are slow.** After it starts, a new endpoint can wait once for about 10 seconds if many silent ones have a backlog: until one of their attempts ends.
