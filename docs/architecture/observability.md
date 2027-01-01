# Observability

Prometheus collects numbers from the API and the workers, Grafana draws them. Both run locally in Docker and are optional.

```bash
pnpm monitoring:up     # needs pnpm dev for something to show
pnpm monitoring:down   # keeps the collected data
pnpm monitoring:check  # checks the configuration and tests the alert rules
```

| Service           | Address                      |
| ----------------- | ---------------------------- |
| Grafana dashboard | http://localhost:3001        |
| Alerts            | http://localhost:9090/alerts |

`GRAFANA_PORT` and `PROMETHEUS_PORT` in `.env` change the ports. Grafana needs no login and only listens on this computer. Nothing can be changed in it: the files in `monitoring/` are the only source.

On Linux, containers cannot reach the loopback address of the host. Set `METRICS_HOST` to the address of the Docker bridge, usually `172.17.0.1`.

## Metrics

Each process serves `/metrics` on a port of its own, 9464 for the API and 9465 for the worker. The public API port does not have them.

| Metric                                                           | Says                                                     |
| ---------------------------------------------------------------- | -------------------------------------------------------- |
| `hookflow_http_request_duration_seconds`                         | Requests to the API by method, route and status          |
| `hookflow_delivery_attempts_total`                               | Attempts by outcome (succeeded, retry, dead) and reason  |
| `hookflow_webhook_duration_seconds`                              | How long receivers take                                  |
| `hookflow_first_attempt_delay_seconds`                           | How late the first attempt is, without waits on purpose  |
| `hookflow_deliveries_postponed_total`                            | How often a delivery waited because its endpoint is slow |
| `hookflow_deliveries_recovered_total`                            | Deliveries that lost their worker or their Redis job     |
| `hookflow_outbox_due_rows`, `hookflow_outbox_oldest_due_seconds` | What has not reached the queue yet                       |
| `hookflow_queue_jobs`                                            | Jobs in Redis by state                                   |
| `hookflow_postgres_up`, `hookflow_redis_up`                      | Whether the worker reaches them                          |

Memory, CPU and event loop metrics of Node.js come with them.

- **Labels never hold IDs, URLs or anything a client invents.** Every new value makes a new time series, so customers could fill the memory of Prometheus. Numbers for one endpoint are in the HookFlow dashboard, which reads them from PostgreSQL.
- **All workers report the same outbox and queue.** Queries take the `max` of them, not the sum.
- **An outage does not break the page.** Reading PostgreSQL and Redis is limited to 3 seconds, and values that cannot be read are left out instead of repeated.

## Alerts

| Alert                 | Fires when                                                          |
| --------------------- | ------------------------------------------------------------------- |
| `ProcessDown`         | The API or a worker does not answer for a minute                    |
| `PostgresUnreachable` | No worker reaches PostgreSQL for a minute                           |
| `RedisUnreachable`    | No worker reaches Redis for a minute                                |
| `OutboxStuck`         | A due delivery has not reached the queue for over a minute          |
| `DeliveriesSlow`      | 5% of first attempts start more than 30 seconds late, for 5 minutes |
| `ApiErrors`           | Over 1% of requests get a 5xx, for 5 minutes                        |
| `WorkersCrashing`     | Deliveries lost their worker in the last 15 minutes                 |

Failing receivers raise no alert: that is normal, and their owners see it in the dashboard.

## Known gaps

- **Nobody is notified.** Alerts only show in Prometheus and Grafana. Sending them needs Alertmanager and somewhere to send them to.
- **No tracing, and logs are plain text.** Following one event means looking it up in the dashboard.
- **Prometheus knows one address for each process.** More workers must be added to `monitoring/prometheus.yml`.
