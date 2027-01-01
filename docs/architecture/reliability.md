# Reliability

What happens when an attempt fails, a worker dies or Redis loses its data.

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> processing: a worker claims it
  processing --> succeeded: 2xx
  processing --> pending: temporary failure, or the worker died
  processing --> dead: permanent failure, or the fifth attempt
  pending --> canceled: endpoint disabled or deleted
  dead --> [*]: a replay creates a new delivery
```

## Retries

A delivery gets five attempts. The waits between them are 5 seconds, 30 seconds, 2 minutes and 10 minutes, each plus a random extra of up to half (jitter). Without jitter, every delivery that failed in one outage would come back at the same moment and could cause the next one.

| Result                                                   | Retried |
| -------------------------------------------------------- | ------- |
| Timeout, DNS error, connection error, lost worker        | Yes     |
| 408, 429, 5xx                                            | Yes     |
| Any other status: the same request would only fail again | No      |
| Private address                                          | No      |

If the receiver sends `Retry-After`, HookFlow waits that long, up to one hour, but never less than its own schedule.

**Retries wait in PostgreSQL, not in Redis.** Saving a failed attempt also adds an outbox row that becomes due at the retry time, in the same transaction. BullMQ has delayed jobs, but Redis could lose them.

## Dead letters

A dead letter is a delivery with status `dead`; there is no second queue. `GET /v1/projects/:projectId/deliveries?status=dead&latest=true` lists the ones nobody has replayed yet.

## Replay

| Route                                       | Does                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `POST .../deliveries/:deliveryId/replay`    | Sends one finished delivery again. 409 if the event is already on its way to that endpoint       |
| `POST .../replays`                          | Sends all matching dead letters again. Filter by endpoint, event type and time; `{}` matches all |
| `GET .../replays` and `GET .../replays/:id` | Shows replays, each with the number of its deliveries in each status                             |

Both need the developer role and are written to the audit log.

A replay creates a new delivery with its own five attempts, so history never changes. The event ID stays the same, so a receiver that already has the event can ignore it.

The worker carries out a bulk replay in batches of 500. Each batch is one transaction that also saves how far it got, so after a crash another worker continues without gaps or repeats. A project can run one bulk replay at a time.

A bulk replay skips disabled and deleted endpoints. It also leaves out `canceled` deliveries, which can be replayed one by one.

## Crash recovery

Every worker looks for two problems every 15 seconds:

- **A lease has expired:** the worker died or stalled. The attempt is recorded as `worker_lost` and follows the retry rules. It counts as an attempt, so an event that crashes workers cannot do so forever.
- **A delivery is five minutes overdue and was not published recently:** Redis lost the job, so it is queued again. If the queue was only slow, the extra job does nothing.

```mermaid
sequenceDiagram
  participant A as Worker A
  participant P as PostgreSQL
  participant B as Worker B
  participant E as Customer's endpoint
  A->>P: claim attempt 1, lease of 60 seconds
  A->>E: POST, event 42
  Note over A: killed before it saves the answer
  loop every 15 seconds
    B->>P: any expired leases?
  end
  B->>P: attempt 1 is worker_lost, attempt 2 due in 5 to 7.5 s
  B->>P: claim attempt 2
  B->>E: POST, event 42 again
  E-->>B: 200, it knows event 42 already
  B->>P: succeeded
```

A killed worker therefore delays its deliveries by about 65 to 85 seconds.

## At least once

HookFlow cannot know whether a receiver got a webhook if the worker died before saving the answer. It sends the webhook again, because a duplicate is better than a lost event. Receivers must ignore event IDs they have already handled.

## Tested on the real processes

Two workers, on 2026-12-26:

| Test                                                | Result                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| Worker killed with 3 requests open                  | Another worker delivered all 3 after 68 seconds                     |
| Receiver answers 500 twice, 20 events               | All delivered on the third attempt, after 5.3-7.3 s and 30.2-44.3 s |
| 1,000 dead deliveries replayed in bulk              | All delivered in 1.5 seconds, one request each                      |
| 5 deliveries without a job, made to look 10 min old | All found and delivered                                             |

## Known gaps

- **An outage longer than about 13 to 19 minutes ends in dead letters**, which someone must replay. Large providers retry for days. More attempts only need a longer list in `retry-policy.ts`.
- **A large replay shares the queue with new events** and can delay them.
- **Endpoints that always fail are not disabled automatically.**
