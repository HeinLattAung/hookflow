# Roadmap

One step at a time: design, build, test, report the remaining risks, get approval, continue.

- [x] 1. Foundation: monorepo, Docker, PostgreSQL, Redis, Next.js, NestJS
- [x] 2. Database: Prisma, ERD, schema, migrations, indexes, multi-tenancy
- [x] 3. Authentication: JWT, refresh tokens, organizations, RBAC, API keys
- [x] 4. Event ingestion: event API, idempotency, transactional outbox
- [x] 5. Delivery: BullMQ workers, HMAC signatures, HTTP delivery
- [x] 6. Reliability: retries with backoff and jitter, dead letters, replay, crash recovery
- [x] 7. Security: SSRF protection, rate limiting, secret encryption and rotation
- [x] 8. Dashboard and SDK: analytics, event explorer, delivery logs, Node.js SDK
- [x] 9. Testing and observability: integration, E2E and load tests, CI, Prometheus, Grafana
- [x] 10. Portfolio release: documentation, diagrams, demo recording, case study

After that, the dashboard was designed again in ten steps: the [frontend roadmap](frontend-roadmap.md). Then it was made safer, faster and smoother in seven: the [upgrade roadmap](upgrade-roadmap.md). Last it got a new look in seven more, a post office at night: the [night roadmap](night-roadmap.md).
