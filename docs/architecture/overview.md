# Architecture

This is the target design. The process layout, infrastructure, [database schema](database.md), [authentication](authentication.md), [event ingestion](ingestion.md) and [delivery](delivery.md) with [retries, replay and crash recovery](reliability.md) exist today, with these [security](security.md) measures. People use the [dashboard](dashboard.md), and applications the [Node.js SDK](../../packages/sdk/README.md). Prometheus and Grafana [watch over it](observability.md).

```mermaid
flowchart TD
  client[Client application] -->|POST /v1/events| api[API]
  api -->|event + outbox row, one transaction| pg[(PostgreSQL)]
  pg --> publisher[Outbox publisher]
  publisher --> redis[(Redis / BullMQ)]
  redis --> worker[Delivery workers]
  worker -->|signed HTTP POST| endpoint[Customer endpoint]
  worker -->|attempt result| pg
  worker -->|retryable failure: delayed outbox row| pg
  worker -->|attempts exhausted| dlq[Dead letter state in PostgreSQL]
  dlq -->|manual replay| pg
```

## Rules the design depends on

- **PostgreSQL is the source of truth.** Redis can lose everything without losing an event.
- **Outbox.** The API stores the event and its outbox row in one transaction, then returns 202. It never calls customer endpoints or depends on Redis to accept an event.
- **At-least-once delivery.** Duplicates are possible, so receivers deduplicate on the event ID. HookFlow never claims exactly-once.
- **Endpoint URLs are hostile input.** The IP address is validated when the connection is made, not only when the URL is saved, so DNS rebinding cannot reach private networks.
- **Every query is scoped to a tenant.**
