# Roadmap

One step at a time: design, build, test, report the remaining risks, get approval, continue.

- [x] 1. Foundation: monorepo, Docker, PostgreSQL, Redis, Next.js, NestJS
- [ ] 2. Database: Prisma, ERD, schema, migrations, indexes, multi-tenancy. The design is approved before any migration is written.
- [ ] 3. Authentication: JWT, refresh tokens, organizations, RBAC, API keys
- [ ] 4. Event ingestion: event API, idempotency, transactional outbox
- [ ] 5. Delivery: BullMQ workers, HMAC signatures, HTTP delivery
- [ ] 6. Reliability: retries with backoff and jitter, dead letters, replay, crash recovery
- [ ] 7. Security: SSRF protection, rate limiting, secret encryption and rotation
- [ ] 8. Dashboard and SDK: analytics, event explorer, delivery logs, Node.js SDK
- [ ] 9. Testing and observability: integration, E2E and load tests, CI, Prometheus, Grafana
- [ ] 10. Portfolio release: documentation, diagrams, demo recording, case study
