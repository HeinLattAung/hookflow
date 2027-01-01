# Dashboard and analytics

The dashboard is a Next.js app that runs in the browser. It has no access to the database and no server code of its own: it calls the same API as everyone else, so the API's permission checks are the only ones that count. Buttons a role cannot use are hidden only for convenience.

The API address is `http://localhost:4000`. To change it, set `NEXT_PUBLIC_API_URL` when building the dashboard, and `CORS_ORIGIN` for the API.

## Sessions

- The access token lives only in memory, never in `localStorage` or a readable cookie. After a reload, the httpOnly refresh cookie gets a new one.
- Each refresh token works once. Requests in one tab share one refresh, and a browser lock lets tabs take turns.
- Signing out in one tab signs out the others and drops everything they had loaded.
- After signing in, the dashboard only returns to paths of its own site. The way back survives the change between signing in and creating an account.
- No other site may show the dashboard in a frame. [Injected scripts are blocked](security.md#scripts-in-the-dashboard).

## What it shows

| Page       | Contents                                                       |
| ---------- | -------------------------------------------------------------- |
| Overview   | What needs someone, and every endpoint on one clock            |
| Events     | Every event by type, its deliveries and its exact data         |
| Deliveries | The log: every attempt with its response, error and next retry |
| Replays    | Replays of failed deliveries and how they went                 |
| Endpoints  | Every endpoint with its last 24 hours, and a page for each one |
| API keys   | Create and revoke keys, with an optional end date              |
| Settings   | Rename or delete the project                                   |
| Members    | Who can open the projects of the organization, and their roles |
| Audit log  | Who changed what, as sentences                                 |

Around every page is the frame: navigation, a switcher for projects, the account and a command menu. The command menu opens forms through the URL (`?new=true`), so a link can do the same.

## Overview

- **The title says whether someone must act.** It counts failures of any age that nobody has sent again, whatever period is chosen. Endpoints that are disabled or deleted are left out, like in a bulk replay. The sentence below it is about the period.
- **The timetable has one lane for each endpoint.** For the last hour it draws every delivery that did not arrive at once, and each mark leads to its details. Longer periods show totals. So does a lane with more than 60 such deliveries, or more than 12 at the same time.
- **A closed time** is drawn dashed and red, from the first failed attempt to the next delivery that arrived, if that took at least a minute. One unlucky delivery is not a closed door.
- The marks are drawings, so a screen reader skips them. The arrow keys read the numbers of each period, the names of the lanes lead to the same deliveries as a list, and there is a table.

A project without events shows the first steps instead: endpoint, API key, event, arrival. Each step is read from the API, so it is ticked however it was done. The command in the guide sends no `Idempotency-Key`: a second try after fixing a mistake must be a new event.

## Lists with details

Events and deliveries keep the list in the layout of their route, and the details are the page inside it. So the list keeps its place, its filters and its older rows while the details change, and `/deliveries/ID?status=dead` still works as a link.

- On a phone the list and the details are two views. Going back returns to the same row.
- "Failed" also hides failures that were sent again (`latest=true`), because nobody has to act on them.
- An event that went to up to four endpoints shows them as shops, each a link to its delivery. More endpoints are rows.
- Sending again opens the new delivery in the same place. The old one then links to the newest.
- The request is put together from the event, exactly like in the worker. Its URL is the one the endpoint has now, and signatures are not shown, because they are not saved.

## Endpoints, keys and settings

- The page of an endpoint uses the same timetable as the overview, with one lane. Editing is a button there. Disabling and deleting are in a menu and ask first, because deliveries that wait for a retry are then canceled.
- "3 need you" counts failures of any age that nobody has sent again. Without any, the list says how many deliveries of the last 24 hours arrived.
- `GET /v1/projects/:projectId/endpoints/:endpointId` also returns the dates of the signing secrets that are valid now, never the secrets. So after a rotation the page can say until when the old one works.
- Up to eight endpoints stand on the street as shops, in order of age. More are a list, with those that need help first.
- A new secret or key is shown once, in a dialog that a click outside does not close. Leaving without copying asks again. Selecting the text and copying it by hand also counts.
- Revoked and expired keys are kept apart from those that work.
- Deleting a project needs its name typed. Its API keys stop at once and waiting deliveries are canceled. Its data stays in the database, but no page or API route returns it.

## Members and audit log

- Both belong to the organization, but they are reached from any of its projects, so there is one navigation. An organization without a project has no page for its members yet.
- Everyone sees the members and can leave. Admins add, change and remove, except owners. The last owner gets no menu, because the API would refuse.
- The descriptions of the roles are in `lib/roles.ts`, and must match the table in [authentication](authentication.md#roles).
- `lib/audit.ts` turns each entry into a sentence. An action it does not know shows its raw name instead of being left out.
- A sentence uses the name saved with the entry, if there is one, and otherwise the name of today.

## Who needs help

The title of the overview comes from `lib/timetable.ts`, always from the last hour, whatever period is shown:

- A shop is closed when its newest attempt failed and nothing was accepted for at least a minute before that, or when HookFlow gave up and nothing arrived since. The line of the timetable turns red and dashed for the same time.
- A disabled endpoint is drawn closed, but the title does not name it: it is closed on purpose.
- What arrived at once is only known to the minute, so a closed time can start or end half a minute off.
- An endpoint that got nothing in the last hour counts as open. Its old failures are still in the title and in the menu.

## When something goes wrong

| Case                                 | What the user sees                                             |
| ------------------------------------ | -------------------------------------------------------------- |
| The API cannot be reached, or fails  | Two more tries, then the message and "Try again"               |
| It fails while data is on the screen | The data stays, with the message above it                      |
| Wrong address, or no access          | "This delivery does not exist". Both look the same, on purpose |
| An error in the dashboard's own code | "This page stopped working". The navigation still works        |
| Signing out fails                    | A message that the user is still signed in                     |

## Updates

Pages update by asking the API again: every second for an open delivery that is on its way, every 2 seconds for an open event, every 3 seconds for the first steps, and every 5 seconds for lists and the overview. For 7 days the overview waits 15 seconds, and for 30 days 30. A list stops once older rows are loaded. Filters are in the URL, so a filtered page can be shared.

The answers that are long and asked for again all the time (analytics, and the lists of events and deliveries) are compressed if the client understands gzip. Answers with secrets are not, because their compressed length can give them away.

Event data is indented without parsing it. `JSON.parse` would show the number `12345678901234567890` as `12345678901234567000`.

## Look and parts

The rules are in [DESIGN.md](../../DESIGN.md), and why these libraries: [decision 4](../decisions/0004-interface-parts.md).

- `app/globals.css` holds every colour, size and corner. Tailwind's own values are removed, so a class outside the design has no effect. A test checks the contrast of the text colours in light and dark.
- `components/` holds the shared parts. What no page needs at first is wrapped in `later()`, so its script comes after the page. Pages do not style their own buttons, fields or dialogs.
- The public page `/` needs no account and asks the API for nothing. Its route is a sample: `lib/simulation.ts` repeats the waits of the worker without the random part, and shows them faster. **When the waits in `retry-policy.ts` change, change them there too**, and in the text of the page. The webhook on the page is signed with the secret `whsec_example`, and a browser test checks the signature.
- `pnpm --filter dashboard build:showcase` builds the public page for hosting without the API: it adds the recording, leads to GitHub instead of signing in, and sends `/login`, `/register` and `/projects` back to `/`. `apps/dashboard/vercel.json` uses it, with `apps/dashboard` as the root directory in Vercel. [Why](../decisions/0005-public-page-on-vercel.md)
- `/design` shows every part in every state. It needs no account, holds only sample data, and no page links to it. The browser tests use it to check the keyboard and phone behaviour.

## Analytics

`GET /v1/projects/:projectId/analytics?range=1h|24h|7d|30d` needs the viewer role.

- A delivery counts in the period in which it was created, by the status it has now. Replaying a failure adds a new delivery and leaves the failure in the numbers.
- The success rate is delivered ÷ (delivered + failed). Waiting and canceled deliveries are left out.
- `late` counts deliveries that arrived after more than one attempt. They are part of `succeeded`.
- `openFailures` stops counting at 1,000, because more would not change what a person does.
- `routes` holds single deliveries, for the last hour only, and is null for an endpoint with more than 60.
- Response times count attempts that got a response, whatever its status. Timeouts are not in them. `p95` is a time that really occurred: 95% of the attempts took at most that long.
- `utcOffset`, in minutes, makes days start at the reader's midnight. In a range that includes a clock change, days before it start an hour off.

`GET /v1/projects/:projectId/analytics/open-failures` gives only the failures, for the count in the menu of every page.

The numbers are counted from the delivery tables on each request, so they are always exact and there is no second copy to keep in step. IDs start with their creation time, so the primary keys find a period without new indexes. With 1.2 million deliveries in one project, 30 days take 225 ms on a laptop: [results](performance.md#a-million-events). A project with many millions a month would need totals saved per hour.
