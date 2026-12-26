# Case study: never lose a webhook

HookFlow is a webhook delivery platform, similar in concept to Svix. An application sends one event to the API. HookFlow signs it, delivers it to every subscribed endpoint, retries failures and shows each attempt in a dashboard.

Sending an HTTP request is easy. The work is in this question: **once HookFlow has said "accepted", what could still lose the event?**

## Finding the ways to lose an event

| What can go wrong                                           | What HookFlow does                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| The event is saved, but the process dies before queueing it | The event and an outbox row are saved in one transaction. A publisher queues it later |
| Redis is down or loses its data                             | PostgreSQL is the source of truth. A sweep finds deliveries without a job             |
| Two workers get the same job                                | One conditional update claims the delivery, so only one of them wins                  |
| A worker dies while sending                                 | Its claim is a 60 second lease. Another worker takes over when it runs out            |
| A worker freezes, wakes up and saves an old result          | A result only counts if its attempt number is still the current one                   |
| The receiver is down                                        | Five attempts over about 13 to 19 minutes, then a dead letter that can be replayed    |
| The client gets no answer and sends the event again         | An idempotency key returns the first event instead of creating a second               |

![The recorded demo: a receiver fails, then a worker is killed](media/demo.gif)

## Why some webhooks arrive twice

A worker sends a webhook and dies before it saves the answer. Did it arrive? Nobody can know. HookFlow must choose between sending it again, perhaps a second time, and dropping it, perhaps losing it.

It sends again. That is called at-least-once delivery, and no design on this side of the network can turn it into exactly-once. The event ID stays the same, so the receiver can ignore the copy. HookFlow says this openly instead of promising more.

## Does it work?

The load test sends 400 events a second and kills the only worker halfway. Afterwards it compares what the API accepted with what the receiver got:

| Accepted | Lost | Arrived twice | 95% accepted within |
| -------: | ---: | ------------: | ------------------: |
|   16,001 |    0 |            18 |              7.5 ms |

The 18 copies are webhooks that were on their way when the worker died. This was a 40 second run on one laptop, so it shows the recovery logic, not years of operation. The [testing page](architecture/testing.md#results-under-load) has the setup and all numbers.

The test also found the limit: one worker sends about 300 webhooks a second. Above that the queue grows, and the answer is a second worker.

## Decisions and their price

**Retries wait in PostgreSQL, not in BullMQ.** BullMQ has delayed jobs, but then Redis would hold the only copy of the plan. The price is an extra row to write and read for every retry.

**The outbox was built by hand.** NestJS has a module for it. In a product that only uses webhooks, the module would be the right choice. Here, reliable delivery is the product.

**Polling instead of `LISTEN/NOTIFY`.** Notifications would save up to half a second for each event, but still need polling as a fallback. One mechanism is easier to trust than two.

**Payloads are stored as text.** `JSON.parse` turns the number `12345678901234567890` into `12345678901234567000`. A delivery service must not change what it delivers, so JavaScript never rewrites the data. The price is raw SQL in a few places.

**`project_id` comes first in the primary keys.** A lookup without the tenant does not fit the API, and foreign keys stop one tenant's event from reaching another's endpoint. The price is longer keys everywhere.

## Security: customers choose where the server connects

A webhook service lets strangers tell a server which address to call. Someone will register `http://169.254.169.254`, the address where cloud providers keep credentials.

Checking the URL when it is saved is not enough, because a host name can point somewhere else a second later. The worker looks the name up once, checks every address, and connects to exactly those. It does not follow redirects. [More on security](architecture/security.md).

## Bugs that the tests found

- **An open redirect.** The sign-in page accepted `/.//evil.test` as a path of its own site. The browser reads it as another site.
- **Monitoring that failed when it was needed.** With Redis down, the metrics page waited forever. It now answers within 3 seconds and leaves out what it cannot read.
- **Numbers that lied.** With the worker down, Grafana still showed PostgreSQL as "Up", its last known state. It now says "Unknown".

To check the tests themselves, parts of the code were broken on purpose. Where no test noticed, a better one was written.

## What is missing

- **Longer retries.** An outage of more than 13 to 19 minutes ends in dead letters. Large providers retry for days.
- **Limits per endpoint.** Twenty endpoints that never answer can block a worker for up to 10 seconds.
- **Cleanup.** Old events are never deleted yet.
- **Production.** HookFlow has only run locally: no hosting, no real customers, and alerts notify nobody.

Each page in [docs/architecture](architecture/overview.md) lists its own gaps.
