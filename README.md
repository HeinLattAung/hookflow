# HookFlow

A webhook delivery platform, similar in concept to Svix. Applications send events to one API; HookFlow signs them, delivers them to every subscribed endpoint, and retries or replays the ones that fail.

**Status: in progress.** Applications send events with the Node.js SDK or the API, and the worker delivers signed webhooks. Failed deliveries are retried, and can be replayed. Private network addresses are blocked, and requests are rate limited. The dashboard shows analytics, events and every delivery attempt, and manages endpoints and API keys. Members and the audit log are only in the API so far. Prometheus and Grafana monitor it, and load tests check that no accepted event is lost, even when a worker is killed. The CI workflow is ready, but has not run on GitHub yet. See the [roadmap](docs/roadmap.md).

## Run it

You need Node.js 24 or newer, pnpm 10 and Docker.

```bash
pnpm install
pnpm run setup   # creates .env with random secrets
pnpm infra:up    # PostgreSQL and Redis
pnpm build       # also generates the Prisma client
pnpm db:migrate  # creates the tables
pnpm dev         # dashboard, API and worker
```

| Service       | Address                            |
| ------------- | ---------------------------------- |
| Dashboard     | http://localhost:3000              |
| API health    | http://localhost:4000/health       |
| API readiness | http://localhost:4000/health/ready |
| API reference | http://localhost:4000/docs         |

Open the dashboard, create an account and a project, and it shows how to send the first event.

With `pnpm dev` running, `pnpm demo` sends a real webhook to a receiver on your computer. The receiver fails once, so you also see a retry.

`pnpm monitoring:up` starts Grafana at http://localhost:3001, with live charts of deliveries, delays and errors. See [observability](docs/architecture/observability.md).

`pnpm check` runs formatting, lint, type checks, tests and builds. It needs PostgreSQL and Redis running, and tests in a temporary database. `pnpm test:browser` and `pnpm test:load` test the whole system; see [testing](docs/architecture/testing.md). `pnpm infra:down` stops the containers and keeps their data.

If port 5432 or 6379 is taken, change `POSTGRES_PORT` or `REDIS_PORT` in `.env`, and the matching URL.

## Layout

| Path                | Contents                                      |
| ------------------- | --------------------------------------------- |
| `apps/api`          | NestJS HTTP API                               |
| `apps/worker`       | NestJS background process that sends webhooks |
| `apps/dashboard`    | Next.js dashboard                             |
| `packages/database` | Prisma schema, migrations and client          |
| `packages/config`   | Environment validation for the API and worker |
| `packages/types`    | Public event types                            |
| `packages/shared`   | Constants shared between apps                 |
| `packages/metrics`  | Prometheus metrics for the API and worker     |
| `packages/sdk`      | [Node.js SDK](packages/sdk/README.md)         |
| `tests`             | Browser and load tests of the whole system    |
| `monitoring`        | Prometheus, alerts and the Grafana dashboard  |

Design: [architecture](docs/architecture/overview.md), [database](docs/architecture/database.md), [authentication](docs/architecture/authentication.md), [event ingestion](docs/architecture/ingestion.md), [delivery](docs/architecture/delivery.md), [reliability](docs/architecture/reliability.md), [security](docs/architecture/security.md), [dashboard](docs/architecture/dashboard.md), [observability](docs/architecture/observability.md), [testing](docs/architecture/testing.md) and [decisions](docs/decisions).
