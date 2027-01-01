# Database design

The SQL is in the [first migration](../../packages/database/prisma/migrations/20261226000000_init/migration.sql).

## ERD

Key columns only. `project_id` is part of the primary key of every project-scoped table.

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "signs in with"
  users ||--o{ organization_members : "joins"
  organizations ||--o{ organization_members : "has"
  organizations ||--o{ projects : "owns"
  organizations ||--o{ audit_logs : "records"
  projects ||--o{ api_keys : "has"
  projects ||--o{ endpoints : "has"
  projects ||--o{ events : "receives"
  projects ||--o{ replay_requests : "has"
  endpoints ||--o{ endpoint_secrets : "signs with"
  endpoints ||--o{ event_deliveries : "receives"
  events ||--o{ event_deliveries : "fans out to"
  events ||--o{ idempotency_keys : "deduplicated by"
  replay_requests |o--o{ event_deliveries : "creates"
  event_deliveries ||--o{ delivery_attempts : "tried by"
  event_deliveries ||--o{ outbox_events : "queued by"

  organization_members {
    uuid organization_id PK
    uuid user_id PK
    enum role
  }
  projects {
    uuid id PK
    uuid organization_id FK
    text slug
  }
  api_keys {
    uuid project_id PK
    uuid id PK
    bytea key_hash UK
  }
  endpoints {
    uuid project_id PK
    uuid id PK
    text url
    text_array subscribed_events
  }
  endpoint_secrets {
    uuid project_id PK
    uuid id PK
    uuid endpoint_id FK
    bytea ciphertext
    timestamptz expires_at
  }
  events {
    uuid project_id PK
    uuid id PK
    text event_type
    json payload
  }
  idempotency_keys {
    uuid project_id PK
    text key PK
    bytea request_hash
    uuid event_id FK
  }
  replay_requests {
    uuid project_id PK
    uuid id PK
    jsonb filter
    enum status
  }
  event_deliveries {
    uuid project_id PK
    uuid id PK
    uuid event_id FK
    uuid endpoint_id FK
    uuid replay_request_id FK
    enum status
    timestamptz next_attempt_at
    timestamptz locked_until
  }
  delivery_attempts {
    uuid project_id PK
    uuid delivery_id PK
    smallint attempt_number PK
    smallint response_status
    text error_code
  }
  outbox_events {
    bigint id PK
    uuid delivery_id FK
    timestamptz available_at
    timestamptz published_at
  }
```

There are 15 tables.

## Multi-tenancy

An organization is the tenant. Its webhook data belongs to projects, so `project_id` is the isolation key.

1. **Primary keys start with `project_id`.** Prisma's `findUnique` on these tables then requires a project. Looking up `/v1/events/:id` by ID alone, the usual cause of cross-tenant leaks, does not fit the API.
2. **Foreign keys include `project_id`.** PostgreSQL refuses a delivery that joins one project's event to another project's endpoint, even if the code has a bug.
3. **The project never comes from the request body.** It comes from the API key, or from a membership check for dashboard users. Another tenant's ID returns 404, so its existence is not revealed.

This leaves one gap: a list query that forgets its `project_id` filter. Tests call the routes as an outsider to catch it. Row-level security would also close the gap; see [decisions](#decisions).

## How an event moves through the tables

**Accept.** One transaction claims the idempotency key, inserts the event, and inserts one delivery and one outbox row per subscribed endpoint. The API returns 202 after the commit. A project can have at most 50 endpoints, to keep this transaction short.

If the idempotency key exists, the stored request hash decides: the same body returns the original event ID, and a different body is an error.

**Publish.** The outbox publisher selects unpublished rows that are due with `FOR UPDATE SKIP LOCKED`, adds them to BullMQ, and marks them published. A crash in between publishes twice, which the next step absorbs.

**Claim.** The worker runs one conditional update, from `pending` to `processing`, which sets a lease and increments `attempt_count`. A duplicate job updates zero rows and is dropped.

**Record.** One transaction inserts the attempt and updates the delivery:

| Result                                | New status  | Also                                              |
| ------------------------------------- | ----------- | ------------------------------------------------- |
| 2xx                                   | `succeeded` |                                                   |
| Retryable failure, attempts left      | `pending`   | Sets `next_attempt_at`, adds a delayed outbox row |
| Permanent failure or no attempts left | `dead`      | This status is the dead letter queue              |
| Endpoint disabled or deleted          | `canceled`  | Checked before sending                            |

This update must match the `attempt_count` from the claim. A worker that stalled past its lease therefore cannot overwrite a newer attempt.

**Recover.** A periodic sweep handles two cases:

- An expired lease means the worker died. The attempt is recorded as `worker_lost` and the delivery is retried. The customer may receive it twice: this is at-least-once delivery.
- A delivery still `pending` well after `next_attempt_at` means Redis lost the job. It gets a new outbox row.

**Replay.** A replay creates new deliveries linked to a `replay_request`. The event and the original delivery never change. One unique constraint, `(project_id, event_id, endpoint_id, replay_request_id)` with `NULLS NOT DISTINCT`, allows one original delivery and one per replay request, so a crashed bulk replay can safely resume.

## Decisions

**Payloads are `json`, not the planned `jsonb`.** `jsonb` reorders keys and drops whitespace. `json` keeps the sender's exact text. The code must read it as text (`payload::text`): JavaScript's `JSON.parse` corrupts large numbers. The cost is slower queries inside payloads, which no feature needs.

**IDs are UUIDv7, generated by the app.** They sort by creation time, so the primary key also serves newest-first lists and cursor pagination. They reveal their creation time, which is acceptable here.

**API keys use SHA-256, passwords use argon2id.** API keys are long random values that cannot be guessed, and need a fast indexed lookup. Passwords need a slow hash.

**Secret rotation overlaps.** The old secret gets an `expires_at`, and deliveries are signed with both until then. An index allows only one current secret per endpoint.

**The outbox is separate from deliveries.** Polling `event_deliveries` directly would also work with one table fewer. A separate table keeps short-lived queue rows out of the permanent history, and gives first sends and retries the same path.

**No row-level security yet.** PostgreSQL could filter every query by tenant, but each request would need a transaction that sets the tenant, plus separate database roles for the API and worker. It can be added later without changing the tables.

**Soft delete only for projects and endpoints**, because history refers to them. A deleted project frees its slug.

## Indexes

| Query                     | Index                                       |
| ------------------------- | ------------------------------------------- |
| List events, newest first | Primary key                                 |
| List events of one type   | `events_type_idx`                           |
| Deliveries of an event    | `event_deliveries_once` (unique constraint) |
| Deliveries of an endpoint | `event_deliveries_endpoint_idx`             |
| Dead letters              | `event_deliveries_dead_idx` (partial)       |
| Sweep for lost jobs       | `event_deliveries_due_idx` (partial)        |
| Sweep for dead workers    | `event_deliveries_lease_idx` (partial)      |
| Next outbox rows          | `outbox_events_unpublished_idx` (partial)   |
| Authenticate an API key   | Unique constraint on `key_hash`             |

Partial indexes contain only the rows in that state, so they stay small as history grows.

## Retention

The worker looks every hour for rows that nothing needs any more and deletes them in batches of 1,000.

| Data                         | Kept                                                           |
| ---------------------------- | -------------------------------------------------------------- |
| Refresh tokens               | Until an hour after they expire, also when used or revoked     |
| Idempotency keys             | 1 day, plus an hour                                            |
| Signing secrets, rotated out | Until an hour after they expire                                |
| Published outbox rows        | 1 day                                                          |
| Events, deliveries, attempts | Forever. Planned: 30 days, but that deletes customers' history |
| Audit logs                   | Forever                                                        |

Used refresh tokens stay until they expire, because using one again must end the session.

Deleting an event also deletes its deliveries and attempts, so it can no longer be replayed. Table partitioning would make deletion cheaper, but complicates every key. It is not worth it at this volume.

## Prisma

The migration is hand-written SQL, and `schema.prisma` describes the same tables for the client. Prisma cannot express everything in it, so these exist only in SQL:

- check constraints
- `NULLS NOT DISTINCT` on `event_deliveries_once`
- the deferred foreign key on `idempotency_keys`
- the unique index on `lower(email)`

Prisma does not notice if a later migration drops one of them. Read every generated migration before applying it.

**Prisma 7, not 8.** Prisma 8 replaces `schema.prisma` and its migrations with a new contract workflow, and its CLI is built around Prisma's hosted platform. `@prisma/client` was still at version 7 when this was chosen.

## What is tested

`pnpm test:integration` builds a temporary database from the real migrations. It checks that:

- cross-project deliveries and cross-organization audit entries are rejected
- there is one original delivery, and one per replay request
- only one of ten concurrent workers can claim a delivery
- racing requests with the same idempotency key create one event
- payload text survives unchanged, and oversized payloads are rejected
- `schema.prisma` matches the migrations

During design, 60,000 events in 20 projects confirmed that the queries in the index table use their indexes, except the API key lookup, where the test table had a single row.

Crash recovery is tested in the worker; see [reliability](reliability.md). For performance, see [results under load](testing.md#results-under-load).
