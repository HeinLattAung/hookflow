# 0007: Places for slow endpoints

Date: 2026-12-31. Status: accepted.

## Context

A worker made 20 attempts at once, in the order of the queue. An endpoint that never answers holds its place for 10 seconds. With 30 such endpoints and a small backlog, none of another customer's 250 events arrived within 25 seconds.

## Options

| Option                                | Result                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| More attempts at once                 | Needs only more silent endpoints to fill up again                                    |
| A limit per endpoint                  | The same: many endpoints with a few places each fill all of them                     |
| BullMQ groups                         | Fair between customers, but only in the paid version                                 |
| Places shared by how endpoints behave | Quick endpoints always have free places. Each worker has to learn who is quick first |

## Decision

A worker has 50 places. Each endpoint is one of three kinds, by its last answer or by an attempt that is taking long right now:

| Kind  | When                                       | Places for one endpoint | For all of the kind |
| ----- | ------------------------------------------ | ----------------------: | ------------------: |
| New   | Not seen by this worker in the last hour   |                       1 |                  15 |
| Quick | Answered within 2 seconds                  |                      20 |                  50 |
| Slow  | Took longer, or has been waiting that long |                       5 |                  25 |

New and slow ones together get at most 40, so 10 are always left for quick endpoints.

A delivery without a place waits, up to a minute, depending on how much is queued for that endpoint. This does not count as an attempt. For a slow endpoint it waits in PostgreSQL, like a retry. Otherwise the wait is short and stays in Redis: PostgreSQL is only read twice a second, which held one busy endpoint to about 40 events a second in the first version.

A failure that comes quickly, such as a refused connection, holds no place for long, so it counts as quick.

## Consequences

- Each worker learns for itself and forgets when it restarts. No shared state can fail or go stale.
- Deliveries to a slow endpoint take longer: 5 at a time per worker.
- A burst to an endpoint that is new to the worker starts with one attempt. The others follow about half a second later.
- Each wait for a slow endpoint writes to PostgreSQL. In the test, 600 deliveries to silent endpoints were queued about 2,100 times in half a minute.
- Quick endpoints of one customer can still fill the places of a worker for a moment. They free them quickly.

The code is in [places.ts](../../apps/worker/src/delivery/places.ts). `pnpm test:slow` repeats the measurement.
