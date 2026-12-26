# HookFlow

Webhook delivery platform, built as a portfolio project for full stack and backend jobs. Read `docs/architecture/overview.md` and `docs/roadmap.md` before changing code.

## Rules

- $0 budget. Never add a paid or hosted dependency without explicit approval. Everything runs locally.
- Build one roadmap step at a time, and wait for approval before the next. Explain the important trade-offs.
- Test every business rule and failure path. Never describe a feature or test as done unless it exists and passes.
- Never store secrets in plain text: hash API keys, encrypt signing secrets.
- Never trust a user-provided webhook URL.
- Never claim exactly-once delivery.
- Keep `docs/` in step with the code. Record significant decisions in `docs/decisions`.

## Working here

- `pnpm check` must pass before a commit. After changing the dashboard or a delivery path, also run `pnpm test:browser` or `pnpm test:load --crash`.
- Metric labels never hold IDs, URLs or client input. Read `docs/architecture/observability.md` before adding metrics.
- Nest 12 is ESM only: relative imports end in `.js`, tests use Vitest (`vi.fn()`). Its docs are indexed at https://docs.nestjs.com/llms.txt.
- Before changing the dashboard's look, read `DESIGN.md`. The frontend steps are in `docs/frontend-roadmap.md`.
- For Next.js, follow `apps/dashboard/AGENTS.md`.
- Every route with `:organizationId` or `:projectId` needs `@RequireRole()`. Read `docs/architecture/authentication.md` before adding routes.
- Validate request input with a Zod `strictObject` through `@Body({ schema })`. A `@Body()` without a schema is not validated.
- Record an audit entry in the same transaction as every administrative change.
- Validate new environment variables in `packages/config` and add them to `.env.example`.
- Database: read `docs/architecture/database.md` first. Prisma cannot see check constraints and some indexes, so read generated migrations before applying them. Never edit an applied migration.
- Read and write `events.payload` with raw SQL as text. The Prisma client corrupts large numbers.
