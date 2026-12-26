# 1. Foundation

Date: 2026-12-26. Status: accepted.

## Decisions

**Modular monolith with a separate worker process.** The API and worker share one repository and database but run and scale separately. Slow customer endpoints cannot exhaust the API. Microservices would add network failure modes without a benefit at this size.

**Only PostgreSQL and Redis run in Docker.** The apps run natively, which keeps memory low on a 16 GB Mac and reloads fast.

**Redis uses `noeviction` and AOF.** When full, it rejects writes instead of silently dropping jobs.

**Configuration fails at startup.** Each process validates its own variables and reports bad ones by name, never by value. The worker's parsed configuration leaves out the JWT secret.

**Zod instead of class-validator.** One validation library covers environment variables, and later request bodies.

**Vitest and oxlint in the Nest apps.** They are the Nest 12 defaults, replacing the planned Jest and ESLint. The dashboard keeps ESLint, the Next.js default.

**No hosted services.** The Nest template's `@nestjs/observe` (external telemetry) and `@nestjs/mau` (deployment) were removed. Prometheus and Grafana run locally in step 9.

## Outbox and idempotency are built by hand

Nest 12 ships `@nestjs/outbox`, `@nestjs/idempotency` and `@nestjs/webhooks`. Step 4 built the outbox and idempotency by hand, because they are the core of this product and the tables were already designed around them. Step 5 did the same for `@nestjs/webhooks`; see [delivery](../architecture/delivery.md#decisions).
