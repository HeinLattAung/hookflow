# HookFlow

A webhook delivery platform, similar in concept to Svix. Applications send events to one API. HookFlow signs them, delivers them to every subscribed endpoint, and retries or replays the ones that fail.

![A pigeon knocks at a closed shop until it opens. Then, in the real app, a receiver breaks and its webhook is replayed. Last, the worker is killed in the middle of a delivery, and a new one finishes it.](docs/media/demo.gif)

**[See the public page](https://hookflow-khaki.vercel.app)**. It is only the front page: the app itself runs on your own computer.

The recording shows the real app ([as a video](docs/media/demo.mp4)). The [case study](docs/case-study.md) explains how it works in five minutes.

## Highlights

- **No accepted event gets lost, even in a crash.** Under 400 events a second with the only worker killed halfway, all 16,001 accepted events arrived. 4 of them arrived twice: delivery is at least once, and the receiver can tell by the event ID. [Results and setup](docs/architecture/testing.md#results-under-load)
- **Failures are handled.** Five attempts with growing, randomized waits, then a dead letter that can be replayed, one by one or in bulk. [Reliability](docs/architecture/reliability.md)
- **Customers' URLs are treated as hostile.** The worker checks the address it really connects to, so webhooks cannot reach private networks. [Security](docs/architecture/security.md)
- **One customer's dead server does not slow down the others.** Endpoints that never answer can fill only a part of each worker. [Slow endpoints](docs/architecture/delivery.md#slow-endpoints)
- **Tenants are separated by the database**, not only by code: every key of a project's data includes the project. [Database](docs/architecture/database.md#multi-tenancy)
- **Tested as a whole.** Unit, API, integration, browser and load tests, with Prometheus alerts that have tests too. [Testing](docs/architecture/testing.md)
- **Fast, with limits that a test checks.** With a million events, lists open in about 10 ms. Motion stays smooth on a computer that is four times slower. [Performance](docs/architecture/performance.md)
- **A dashboard with its own design.** It works on a phone and with the keyboard alone, and every page is checked for accessibility in light and dark. [The rules](DESIGN.md)

## The dashboard

Every delivery has a route: the attempts, the waits between them and how it ended.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/delivery-dark.png">
  <img src="docs/media/delivery-light.png" alt="A list of deliveries. The open one failed three times with 503, and arrived at the fourth attempt after 3 minutes and 15 seconds.">
</picture>

Every endpoint is a shop. The overview says first whether one of them is closed, and why. Below it, all endpoints share one clock, so an outage is easy to see.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/overview-dark.png">
  <img src="docs/media/overview-light.png" alt="The overview, titled Warehouse is not answering the door, with a shop whose shutter is down and the answer 404. Below it, two endpoints over the last hour. The history is invented.">
</picture>

## Built with

| Part        | Technology                                            |
| ----------- | ----------------------------------------------------- |
| API, worker | TypeScript, NestJS, Prisma, BullMQ                    |
| Data        | PostgreSQL, Redis                                     |
| Dashboard   | Next.js, React, TanStack Query, Tailwind CSS, Base UI |
| Tests       | Vitest, Playwright, axe-core, k6                      |
| Operations  | Docker Compose, Prometheus, Grafana, GitHub Actions   |

Everything runs locally and costs nothing.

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

Open http://localhost:3000. The first page has a shop that you can close and open, to watch how a delivery fails and recovers. Create an account and a project, and a guide leads to the first webhook. Or run `pnpm demo` in a second terminal: it sends a real webhook to a receiver on your computer, which fails once, so you also see a retry. `pnpm demo:seed` adds a demo account with sample data; its login is at the top of `tests/demo/seed.ts`.

| Service       | Address                                           |
| ------------- | ------------------------------------------------- |
| Dashboard     | http://localhost:3000                             |
| API reference | http://localhost:4000/docs                        |
| API readiness | http://localhost:4000/health/ready                |
| Grafana       | http://localhost:3001, after `pnpm monitoring:up` |

`pnpm infra:down` stops the containers and keeps their data. If port 5432 or 6379 is taken, change `POSTGRES_PORT` or `REDIS_PORT` in `.env`, and the matching URL.

## Send an event

```ts
import { HookFlow } from '@hookflow/sdk';

const hookflow = new HookFlow({ apiKey: process.env.HOOKFLOW_API_KEY! });

await hookflow.sendEvent({
  eventType: 'order.created',
  data: { orderId: 'ord_123', total: 49.9 },
  idempotencyKey: 'ord_123-created', // safe to repeat
});
```

The [SDK](packages/sdk/README.md) also verifies webhooks on the receiving side. It is not on npm.

## Find your way

Start with the [architecture](docs/architecture/overview.md). It has a diagram and a guide to all other pages. The [decisions](docs/decisions) explain the choices of tools, and [DESIGN.md](DESIGN.md) holds the rules of the interface.

| Path                | Contents                                      |
| ------------------- | --------------------------------------------- |
| `apps/api`          | NestJS HTTP API                               |
| `apps/worker`       | NestJS background process that sends webhooks |
| `apps/dashboard`    | Next.js dashboard                             |
| `packages/database` | Prisma schema, migrations and client          |
| `packages/config`   | Environment validation for the API and worker |
| `packages/types`    | Public event types                            |
| `packages/shared`   | Signatures, encryption and address checks     |
| `packages/metrics`  | Prometheus metrics for the API and worker     |
| `packages/sdk`      | Node.js SDK                                   |
| `tests`             | Browser, speed and load tests, demo recorder  |
| `monitoring`        | Prometheus, alerts and the Grafana dashboard  |

`pnpm check` runs formatting, lint, type checks, tests and builds in temporary databases. It needs `pnpm infra:up`.

## Limits

This is a portfolio project. Only its public page is online. The app runs locally and in CI, and has never run in production. There is no email (so no password reset), and events are kept forever. Accessibility was checked with a program and the keyboard, not with a real screen reader. The [case study](docs/case-study.md#what-is-missing) and each architecture page list what is missing.
