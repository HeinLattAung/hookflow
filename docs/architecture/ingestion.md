# Event ingestion

```mermaid
sequenceDiagram
  participant C as Customer's server
  participant A as API
  participant P as PostgreSQL
  participant W as Worker
  participant R as Redis (BullMQ)
  C->>A: POST /v1/events
  A->>P: idempotency key, event, deliveries, outbox rows (one transaction)
  A-->>C: 202 with the event ID
  loop every 0.5 seconds
    W->>P: lock due outbox rows
    W->>R: add one job per delivery
    W->>P: mark the rows published
  end
```

## What a 202 means

The event is stored in PostgreSQL, with one delivery for each endpoint that was enabled and subscribed at that moment. The API does not contact Redis or any customer's server, so it accepts events while Redis is down.

Changing an endpoint later does not affect events already accepted.

## Idempotency

A client that gets no answer cannot know whether its event was saved. It can repeat the request with the same `Idempotency-Key` header:

| Request                     | Answer                                                       |
| --------------------------- | ------------------------------------------------------------ |
| Same key, same body         | 202, the original event ID, and `Idempotency-Replayed: true` |
| Same key, different body    | 422                                                          |
| Same key at the same moment | Waits for the first request, then answers as above           |
| Same key after 24 hours     | Accepted as a new event                                      |

"Same body" means the same bytes. The header is optional, but without it a repeated request creates a second event.

## Exact payloads

PostgreSQL extracts `data` from the raw request body. JavaScript never rewrites it, because `JSON.parse` turns `12345678901234567890` into `12345678901234567000`.

PostgreSQL cannot process some valid JSON: `\u0000`, half of a surrogate pair, and very deep nesting. These get a 400. The whole request body is limited to 256 KB.

## The outbox publisher

It runs in the worker process, and any number of workers can run it at once. `FOR UPDATE SKIP LOCKED` gives each one different rows.

- **Redis is down:** rows wait in PostgreSQL and are published when it returns.
- **The worker dies after adding jobs but before marking the rows:** the rows are published again. The job ID comes from the outbox row, so BullMQ ignores the duplicate while it still holds the first job. If that job already finished, the worker's claim in step 5 must reject the duplicate.

Polling adds up to half a second before the first attempt. PostgreSQL's `LISTEN/NOTIFY` would remove it, but still needs polling as a fallback, so it is not worth it yet.

## Signing secrets

Creating an endpoint returns its signing secret once. It is stored encrypted with AES-256-GCM, tied to the endpoint's ID so it cannot be moved to another endpoint.

## Known gaps

- **Jobs wait in the queue.** Step 5 adds the code that sends them.
- **Redis losing a published job leaves its delivery pending.** Step 6 adds the sweep that finds it.
- **Endpoint URLs may point to private networks.** Step 7 blocks this. It must be done before the worker runs anywhere public.
- **A lost signing secret cannot be replaced** without creating a new endpoint, until step 7 adds rotation.
- **Published outbox rows and expired idempotency keys are not deleted yet.**
