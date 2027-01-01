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
|   16,001 |    0 |             4 |              7.1 ms |

The 4 copies are webhooks that were on their way when the worker died. This was a 40 second run on one laptop, so it shows the recovery logic, not years of operation. The [testing page](architecture/testing.md#results-under-load) has the setup and all numbers.

The test also found the limit: one worker sends about 800 webhooks a second. Above that the queue grows, and the answer is a second worker.

## Decisions and their price

**Retries wait in PostgreSQL, not in BullMQ.** BullMQ has delayed jobs, but then Redis would hold the only copy of the plan. The price is an extra row to write and read for every retry.

**The outbox was built by hand.** NestJS has a module for it. In a product that only uses webhooks, the module would be the right choice. Here, reliable delivery is the product.

**Polling instead of `LISTEN/NOTIFY`.** Notifications would save up to half a second for each event, but still need polling as a fallback. One mechanism is easier to trust than two.

**Payloads are stored as text.** `JSON.parse` turns the number `12345678901234567890` into `12345678901234567000`. A delivery service must not change what it delivers, so JavaScript never rewrites the data. The price is raw SQL in a few places.

**`project_id` comes first in the primary keys.** A lookup without the tenant does not fit the API, and foreign keys stop one tenant's event from reaching another's endpoint. The price is longer keys everywhere.

## One dead server must not stop the others

The first worker made 20 attempts at once, in the order of the queue. An endpoint that never answers holds its place for 10 seconds. With 30 of them, none of another customer's 250 events arrived within 25 seconds.

A limit per endpoint does not help, because many endpoints fill all places together. So a worker now learns which endpoints answer quickly, and always keeps places free for them. In the same test all 250 arrive, 95% of them within half a second. The price: deliveries to a slow endpoint take longer. [The options](decisions/0007-places-for-slow-endpoints.md)

## Security: customers choose where the server connects

A webhook service lets strangers tell a server which address to call. Someone will register `http://169.254.169.254`, the address where cloud providers keep credentials.

Checking the URL when it is saved is not enough, because a host name can point somewhere else a second later. The worker looks the name up once, checks every address, and connects to exactly those. It does not follow redirects. [More on security](architecture/security.md).

The dashboard has the opposite problem: it shows text that strangers sent. The browser runs only the scripts that belong to HookFlow, and tests try to put others in. [How](decisions/0006-browser-protection.md)

## A dashboard for someone in a hurry

The reader is a developer who looks for a failure. The first version had tables, coloured labels and one chart that added everything up. It worked, but an outage was hard to see, and it looked like every other dashboard.

The second version starts from one idea: **a webhook has a route.** It is tried, waits, is tried again, and arrives or does not. The same drawing appears small in a list, large on a delivery, and on one clock for all endpoints.

![One delivery with three failed attempts and the fourth that arrived](media/delivery-light.png)

The third version keeps that layout and tells it as a story: **HookFlow is a small post office at night.** A pigeon carries each webhook to a shop, and every endpoint is a shop. If the shutter is down, nobody takes the webhook, so the pigeon waits and knocks again. Someone who has never heard of webhooks can follow it.

- **Prototypes first.** Three directions were built as screens before the second version, and three looks before the third, and only then the app was changed. [The route](decisions/0003-design-direction.md), [the night](decisions/0008-night-design.md).
- **The picture never replaces the fact.** A title may say "Nobody answered", but 503 stands beside it. Buttons, tables and errors use exact words.
- **The title answers the question.** It names the shop that is closed, with the button that helps beside it.
- **Colour never says something alone.** Green is delivered and red is failed, and there is always a shape or a word as well.
- **The rules are written down.** [DESIGN.md](../DESIGN.md) says what belongs where, and one page of the app shows every part in every state.
- **Motion shows what changed,** and nothing else moves. It uses only what the browser can move without drawing the page again.

The price: the drawings are hand-made and have limits. With more than 60 late deliveries in an hour, a lane shows totals instead, and more than eight endpoints are a list instead of a street.

## Fast on a slow computer

Speed was measured before anything was changed, with a browser four times slower and a slow connection. Now a test fails if a page gets heavier or an action stutters.

| First visit | Scripts before | Scripts now |
| ----------- | -------------: | ----------: |
| Public page |         294 KB |      186 KB |
| Sign in     |         247 KB |      170 KB |

With a million events in one project, lists open in about 10 ms, and the analytics of 30 days went from 578 to 225 ms. The price is in the app itself: its scripts come later, but all together they grew from 318 to 340 KB. [All results](architecture/performance.md)

## Bugs found on the way

- **A password in the address.** Whoever pressed "Sign in" before the scripts had loaded sent the email and the password as part of the page's address.
- **An open redirect.** The sign-in page accepted `/.//evil.test` as a path of its own site. The browser reads it as another site.
- **Monitoring that failed when it was needed.** With Redis down, the metrics page waited forever. It now answers within 3 seconds and leaves out what it cannot read.
- **Numbers that lied.** With the worker down, Grafana still showed PostgreSQL as "Up", its last known state. It now says "Unknown".
- **A secret that never appeared.** Adding the first endpoint changed the page around the form, so React threw the form away together with the new signing secret. A review before the release found it, and now a test does.
- **Data out of reach.** Long payloads could not be scrolled with the keyboard in every browser. The accessibility test found it.

To check the tests themselves, parts of the code were broken on purpose. Where no test noticed, a better one was written.

## What is missing

- **Longer retries.** An outage of more than 13 to 19 minutes ends in dead letters. Large providers retry for days.
- **Deleting old events.** Expired sessions and keys are cleaned up, but events are kept forever.
- **A new password.** Without email, nobody can reset a forgotten one.
- **Production.** The app has only run locally and in CI. Only its [public page](https://hookflow-khaki.vercel.app) is online. There are no real customers, and alerts notify nobody.

Each page in [docs/architecture](architecture/overview.md) lists its own gaps.
