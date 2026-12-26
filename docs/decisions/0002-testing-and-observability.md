# 2. Testing and observability

Date: 2026-12-26. Status: accepted.

**Prometheus and Grafana are optional.** They sit behind a Docker Compose profile, so `pnpm infra:up` stays small on a 16 GB Mac.

**Metrics have their own port.** On the API port, one forgotten proxy rule would publish them. A token would be one more secret to manage.

**`@prometheus-io/client` instead of `prom-client`.** The Prometheus project took over the library, and the old package is deprecated. The new one is still below version 1.0, so only `packages/metrics` imports it.

**Browser tests are not part of `pnpm check`.** They need a browser download. CI always runs them.

**The load test counts deliveries, not only response times.** Fast answers mean nothing if events get lost. k6 creates the load, and our own script compares what was accepted with what arrived.

**k6 runs in Docker**, so there is nothing to install. It is AGPL-licensed, which does not affect HookFlow: it is only run as a separate program.

**GitHub Actions are pinned to commits.** A tag can be moved to other code.
