# Testing

| Command              | Runs                                                                                      | Needs                |
| -------------------- | ----------------------------------------------------------------------------------------- | -------------------- |
| `pnpm check`         | Formatting, lint, types, unit, API and integration tests, builds                          | `pnpm infra:up`      |
| `pnpm test:browser`  | The main flows in a real browser                                                          | also Chromium, below |
| `pnpm test:slow`     | Whether endpoints that never answer [delay the others](delivery.md#slow-endpoints)        |                      |
| `pnpm test:speed`    | How heavy, fast and smooth the dashboard is: [performance](performance.md)                | Chromium             |
| `pnpm test:large`    | How fast lists and analytics are with [a million events](performance.md#a-million-events) |                      |
| `pnpm test:showcase` | The public page on its own, as it is hosted: no API, no dead links                        | Chromium             |
| `pnpm test:load`     | Events at a fixed rate, and a check that each one arrived                                 | also Docker, for k6  |

```bash
pnpm --filter @hookflow/system-tests exec playwright install --only-shell chromium
```

Tests never touch the development data. They create a temporary PostgreSQL database and use Redis databases 13 to 15.

## Browser and load tests

Both start the built API, worker and dashboard as real processes, on ports of their own ([stack.ts](../../tests/stack.ts)), so `pnpm dev` can keep running. Logs are in `tests/test-results/logs`.

The browser tests cover: from registration to the first verified webhook, finding and replaying a failure, a retry that shows up by itself, sessions in several tabs, the public page and its sample delivery, signing in before the scripts have loaded, redirects after it, and what a viewer may do. `accessibility.spec.ts` opens every page at 375 and 1440 pixels, in light and dark, and checks it with axe-core. On the phone size it also checks that nothing is wider than the screen and that a finger can hit every control. `small-screens.spec.ts` checks what only goes wrong with little room: words that break, cut lines and marks, hidden failures, and the top bar, the lists and the dialogs on a phone that is held sideways or has its keyboard open. The tests of the shared parts, the first page and a retried delivery fail if a costly property moves or something moves for over 300 ms. With "reduce motion" on, the shared parts and the first page may not move at all. A program finds only some of the problems, so a new page still needs a try with the keyboard alone. A failed test leaves a trace to open with `playwright show-trace`. There are no automatic reruns: a test that only sometimes passes is a bug.

They found two bugs in the dashboard: the creator of a first project did not get the buttons to change it until a reload, and filter checkboxes jumped back while the page updated.

The load test compares three numbers: the events that the API accepted, those in PostgreSQL, and those that the receiver got. It fails if one is missing, if a request fails, or if 5% of requests take over 100 ms.

## The demo recording

`pnpm demo:record` creates `docs/media` again. It drives the same real processes, really kills the worker, and stops with an error if the story does not come true. Only the day of history is invented, and the street at the start is the sample of the first page. It needs `ffmpeg`.

A new recording has no voice, but prints when each caption appears. `pnpm demo:voice` adds a computer voice, [Chatterbox](https://github.com/resemble-ai/chatterbox) (MIT), which reads the lines in `tests/demo/voice.ts`. It needs a Python with the package `chatterbox-tts`, given as `PYTHON`. The model adds a mark to the sound, which nobody hears, that says it was made by a computer. The times in that file belong to one recording, so put in the printed ones after a new one. It stops if a line is too long for its caption.

## Results under load

On 2027-01-01, on an Apple laptop with 10 cores assigned to Docker. The API, one worker, PostgreSQL, Redis, k6 and the receiver shared the machine. The receiver took 20 to 80 ms to answer.

|                                    | 200 events/s, 20 s | 400 events/s, 40 s, worker killed halfway | 800 events/s, 20 s   |
| ---------------------------------- | ------------------ | ----------------------------------------- | -------------------- |
| Accepted                           | 4,001              | 16,001                                    | 16,001               |
| **Lost**                           | **0**              | **0**                                     | **0**                |
| Delivered more than once           | 0                  | 4                                         | 0                    |
| Time to accept, median / 95% / 99% | 3.1 / 5.9 / 7.3 ms | 3.4 / 7.1 / 8.9 ms                        | 7.6 / 11.8 / 16.6 ms |
| Wait before sending, median / 95%  | 0.3 / 0.5 s        | 0.4 / 0.5 s                               | 0.5 / 0.8 s          |

- The 4 duplicates were being sent when the worker was killed. HookFlow cannot know whether they arrived, so it sends them again: [at least once](reliability.md#at-least-once). The number changes from run to run. On 2026-12-26 it was 18.
- One worker sent about 800 webhooks a second. At 1,200 events a second the test fails: accepting an event takes 0.4 seconds, and the queue grows. Still nothing was lost. Before the worker had [50 places](../decisions/0007-places-for-slow-endpoints.md) instead of 20, it sent about 300.
- The wait at 200 events a second is mostly the outbox being read twice a second.
- These are short runs on one laptop. They do not show what happens after days.

## CI

[ci.yml](../../.github/workflows/ci.yml) runs all of this on GitHub for every pull request and push to `main`. The load test is small there and kills the worker, because shared runners are too slow to say anything about speed.

It first ran on GitHub on 2026-12-26, and both jobs passed in under 4 minutes.
